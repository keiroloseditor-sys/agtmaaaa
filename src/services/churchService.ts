import { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  onSnapshot,
  Query,
  query,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getTodayIso, sha256Hex } from '../lib/utils';
import {
  AccessRequest,
  AttendanceRecord,
  AttendanceStatus,
  Church,
  ChurchInvite,
  MeetingSession,
  VisitationLog,
  YouthMember,
} from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'keiroloseditor@gmail.com';
export const PREAUTHORIZED_SERVANT_EMAILS = ['minaadlyadly123@gmail.com'] as const;
export const DEFAULT_PASSCODE = '2026';
export const DEFAULT_CHURCH_NAME = 'كنيسة الملاك روفائيل';
export const DEFAULT_MEETING_DAY = 'الخميس';
export const DEFAULT_GROUPS = ['جامعيين', 'خريجين'];

export class UnauthorizedServantError extends Error {
  email: string;
  churchId: string | null;

  constructor(email: string, churchId: string | null) {
    super('غير مصرح لهذا الحساب بالدخول للوحة التحكم.');
    this.name = 'UnauthorizedServantError';
    this.email = email;
    this.churchId = churchId;
  }
}

export class InviteRejectedError extends Error {
  churchId: string;

  constructor(message: string, churchId: string) {
    super(message);
    this.name = 'InviteRejectedError';
    this.churchId = churchId;
  }
}

export function generateSecretControlKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `MLK-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function generateInviteId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `inv_${hex.slice(0, 24)}`;
}

function isPermissionDeniedError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'permission-denied' ||
    code.endsWith('/permission-denied') ||
    msg.includes('missing or insufficient permissions')
  );
}

const LEGACY_DEFAULT_CHURCH_NAMES = new Set([
  'كنيسة الشهيد العظيم مارجرجس',
  'كنيسة الملاك ميخائيل بـ 20 فيصل',
  'كنيسة الملاك ميخائيل بالعشرين فيصل',
]);

const LEGACY_DEFAULT_GROUPS = [
  'شباب جامعة',
  'بنات جامعة',
  'مرحلة ثانوي',
  'خريجين وعاملين',
];

async function normalizeChurchDefaults(church: Church): Promise<Church> {
  const needsNameMigration = LEGACY_DEFAULT_CHURCH_NAMES.has(church.churchName);
  const needsDayMigration = church.meetingDay === 'الجمعة';
  const hasRemovedMixedGroup =
    Array.isArray(church.groups) && church.groups.includes('ولاد وبنات');
  const needsGroupsMigration =
    hasRemovedMixedGroup ||
    (Array.isArray(church.groups) &&
      church.groups.length === LEGACY_DEFAULT_GROUPS.length &&
      LEGACY_DEFAULT_GROUPS.every((g) => church.groups.includes(g)));

  if (!needsNameMigration && !needsDayMigration && !needsGroupsMigration) {
    return church;
  }

  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  const nextChurch: Church = { ...church };

  if (needsNameMigration) {
    patch.churchName = DEFAULT_CHURCH_NAME;
    nextChurch.churchName = DEFAULT_CHURCH_NAME;
  }
  if (needsDayMigration) {
    patch.meetingDay = DEFAULT_MEETING_DAY;
    nextChurch.meetingDay = DEFAULT_MEETING_DAY;
  }
  if (needsGroupsMigration) {
    const cleanedGroups = Array.isArray(church.groups)
      ? church.groups.filter((g) => g !== 'ولاد وبنات' && !LEGACY_DEFAULT_GROUPS.includes(g))
      : [];
    const migratedGroups =
      cleanedGroups.length > 0 && !LEGACY_DEFAULT_GROUPS.every((g) => church.groups.includes(g))
        ? cleanedGroups
        : [...DEFAULT_GROUPS];
    patch.groups = migratedGroups;
    nextChurch.groups = migratedGroups;
  }

  try {
    await updateDoc(doc(db, 'churches', church.id), patch);
  } catch (err) {
    console.warn('Could not persist migrated church defaults:', err);
  }
  return nextChurch;
}

function buildScopedQuery(path: string, church: Church) {
  const colRef = collection(db, path);
  return query(colRef, where('ownerId', '==', church.ownerId));
}

function isTransientOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    code.endsWith('/unavailable') ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('failed to get document') ||
    msg.includes('offline')
  );
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!isTransientOfflineError(error) || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 700));
    }
  }
  throw lastError;
}

async function getDocsVerified(
  q: Query<DocumentData, DocumentData>
): Promise<QuerySnapshot<DocumentData, DocumentData>> {
  return withTransientRetry(async () => {
    const snap = await getDocs(q);
    if (snap.empty && snap.metadata.fromCache) {
      throw new Error('Could not reach Cloud Firestore backend while loading church');
    }
    return snap;
  });
}

async function redeemChurchInvite(
  user: User,
  churchId: string,
  inviteId: string
): Promise<Church> {
  const email = (user.email || '').trim().toLowerCase();
  const inviteRef = doc(db, 'churches', churchId, 'invites', inviteId);
  let inviteSnap;
  try {
    inviteSnap = await withTransientRetry(() => getDoc(inviteRef));
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      throw new InviteRejectedError(
        'رابط الدعوة ده موقوف أو منتهي الصلاحية أو مقفول على إيميل تاني غير إيميلك.',
        churchId
      );
    }
    throw err;
  }

  if (!inviteSnap.exists()) {
    throw new InviteRejectedError('رابط الدعوة ده غير موجود أو اتلغى من أمين الخدمة.', churchId);
  }

  const inviteData = inviteSnap.data() as Omit<ChurchInvite, 'id'>;
  if (!inviteData.active) {
    throw new InviteRejectedError('أمين الخدمة وقّف رابط الدعوة ده.', churchId);
  }
  if (inviteData.usedCount >= inviteData.maxUses) {
    throw new InviteRejectedError('رابط الدعوة ده خلص عدد مرات الاستخدام المسموح به.', churchId);
  }
  if (inviteData.expiresAtMs > 0 && Date.now() >= inviteData.expiresAtMs) {
    throw new InviteRejectedError('انتهت مدة صلاحية رابط الدعوة ده.', churchId);
  }
  if (inviteData.allowedEmail && inviteData.allowedEmail.toLowerCase() !== email) {
    throw new InviteRejectedError(
      `رابط الدعوة ده مخصص فقط للإيميل (${inviteData.allowedEmail}).`,
      churchId
    );
  }

  const churchRef = doc(db, 'churches', churchId);
  const batch = writeBatch(db);
  batch.update(inviteRef, {
    usedCount: inviteData.usedCount + 1,
    lastClaimedBy: user.uid,
    lastClaimedEmail: email,
    updatedAt: serverTimestamp(),
  });
  batch.update(churchRef, {
    servantEmails: arrayUnion(email),
    lastInviteId: inviteId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      throw new InviteRejectedError(
        'تعذر تفعيل رابط الدعوة: ممكن تكون البوابة مقفولة مؤقتاً أو الرابط انتهت صلاحيته أو قايمة الخدام اكتملت.',
        churchId
      );
    }
    throw err;
  }

  const churchSnap = await withTransientRetry(() => getDoc(churchRef));
  if (!churchSnap.exists()) {
    throw new InviteRejectedError('تعذر تحميل بيانات الكنيسة بعد تفعيل الدعوة.', churchId);
  }
  return normalizeChurchDefaults({
    id: churchSnap.id,
    ...(churchSnap.data() as Omit<Church, 'id'>),
  });
}

export async function findOrCreateChurchForUser(
  user: User,
  requestedChurchId?: string | null,
  requestedInviteId?: string | null
): Promise<Church> {
  const email = (user.email || '').trim().toLowerCase();
  const isAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL;
  const validRequestedChurch =
    requestedChurchId && /^[a-zA-Z0-9_\-]+$/.test(requestedChurchId)
      ? requestedChurchId
      : null;
  const validInviteId =
    requestedInviteId && /^[a-zA-Z0-9_\-]+$/.test(requestedInviteId)
      ? requestedInviteId
      : null;

  if (validRequestedChurch) {
    try {
      const snap = await withTransientRetry(() =>
        getDoc(doc(db, 'churches', validRequestedChurch))
      );
      if (snap.exists()) {
        return normalizeChurchDefaults({
          id: snap.id,
          ...(snap.data() as Omit<Church, 'id'>),
        });
      }
    } catch (err) {
      if (!isPermissionDeniedError(err)) {
        throw err;
      }
      // Not yet authorized directly on this church; try redeeming invite if present
      if (validInviteId) {
        return redeemChurchInvite(user, validRequestedChurch, validInviteId);
      }
      if (!isAdmin) {
        throw new UnauthorizedServantError(email, validRequestedChurch);
      }
    }

    if (validInviteId) {
      return redeemChurchInvite(user, validRequestedChurch, validInviteId);
    }
  }

  try {
    const q = query(
      collection(db, 'churches'),
      where('servantEmails', 'array-contains', email)
    );
    const snap = await getDocsVerified(q);
    if (!snap.empty) {
      const first = snap.docs[0];
      return normalizeChurchDefaults({
        id: first.id,
        ...(first.data() as Omit<Church, 'id'>),
      });
    }

    if (isAdmin) {
      const adminQ = query(
        collection(db, 'churches'),
        where('ownerEmail', '==', BOOTSTRAPPED_ADMIN_EMAIL)
      );
      const adminSnap = await getDocsVerified(adminQ);
      if (!adminSnap.empty) {
        const mainChurch = adminSnap.docs[0];
        return normalizeChurchDefaults({
          id: mainChurch.id,
          ...(mainChurch.data() as Omit<Church, 'id'>),
        });
      }
    }
  } catch (error) {
    if (error instanceof UnauthorizedServantError || error instanceof InviteRejectedError) {
      throw error;
    }
    if (isPermissionDeniedError(error) && !isAdmin) {
      throw new UnauthorizedServantError(email, validRequestedChurch);
    }
    handleFirestoreError(error, OperationType.LIST, 'churches');
  }

  // Strict Closed Gate: ONLY the Bootstrapped Admin may create the initial church workspace
  if (!isAdmin) {
    throw new UnauthorizedServantError(email, validRequestedChurch);
  }

  const newChurchId = `church_${user.uid.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 24)}`;
  const passcodeHash = await sha256Hex(DEFAULT_PASSCODE);
  const safeLeadName = (user.displayName || 'أمين الخدمة').trim().slice(0, 100) || 'أمين الخدمة';
  const initialServants = Array.from(
    new Set([email, BOOTSTRAPPED_ADMIN_EMAIL, ...PREAUTHORIZED_SERVANT_EMAILS])
  ).slice(0, 20);
  const newChurchPayload = {
    ownerId: user.uid,
    ownerEmail: email,
    churchName: DEFAULT_CHURCH_NAME,
    meetingName: 'اجتماع الشباب والشابات',
    meetingDay: DEFAULT_MEETING_DAY,
    leadServantName: safeLeadName,
    passcodeHash,
    requirePasscode: true,
    autoLockMinutes: 30,
    absenceAlertThreshold: 2,
    groups: DEFAULT_GROUPS,
    servantEmails: initialServants,
    whatsappTemplate:
      'سلام ونعمة يا {name}، افتقدناك جداً في {meeting}! بنصليلك دايماً ومستنيينك الأسبوع الجاي.',
    requireControlKey: false,
    controlKeyHash: '',
    lockdownMode: false,
    securityEpoch: 1,
    lastInviteId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'churches', newChurchId), newChurchPayload);
    const createdSnap = await getDoc(doc(db, 'churches', newChurchId));
    return {
      id: createdSnap.id,
      ...(createdSnap.data() as Omit<Church, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `churches/${newChurchId}`);
  }
}

export function subscribeToChurch(
  churchId: string,
  onData: (church: Church) => void,
  onPermissionDenied?: () => void
) {
  const path = `churches/${churchId}`;
  return onSnapshot(
    doc(db, 'churches', churchId),
    (snapshot) => {
      if (snapshot.exists()) {
        onData({ id: snapshot.id, ...(snapshot.data() as Omit<Church, 'id'>) });
      }
    },
    (error) => {
      if (isPermissionDeniedError(error) && onPermissionDenied) {
        onPermissionDenied();
        return;
      }
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeToMembers(
  church: Church,
  _user: User,
  onData: (members: YouthMember[]) => void,
  onPermissionDenied?: () => void
) {
  const path = `churches/${church.id}/members`;
  const q = buildScopedQuery(path, church);
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<YouthMember, 'id'>),
      }));
      list.sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
      onData(list);
    },
    (error) => {
      if (isPermissionDeniedError(error) && onPermissionDenied) {
        onPermissionDenied();
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToSessions(
  church: Church,
  _user: User,
  onData: (sessions: MeetingSession[]) => void,
  onPermissionDenied?: () => void
) {
  const path = `churches/${church.id}/sessions`;
  const q = buildScopedQuery(path, church);
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MeetingSession, 'id'>),
      }));
      list.sort((a, b) => b.date.localeCompare(a.date));
      onData(list);
    },
    (error) => {
      if (isPermissionDeniedError(error) && onPermissionDenied) {
        onPermissionDenied();
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToAttendance(
  church: Church,
  _user: User,
  onData: (records: AttendanceRecord[]) => void,
  onPermissionDenied?: () => void
) {
  const path = `churches/${church.id}/attendance`;
  const q = buildScopedQuery(path, church);
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AttendanceRecord, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      if (isPermissionDeniedError(error) && onPermissionDenied) {
        onPermissionDenied();
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToVisitations(
  church: Church,
  _user: User,
  onData: (logs: VisitationLog[]) => void,
  onPermissionDenied?: () => void
) {
  const path = `churches/${church.id}/visitations`;
  const q = buildScopedQuery(path, church);
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<VisitationLog, 'id'>),
      }));
      list.sort((a, b) => b.visitDate.localeCompare(a.visitDate));
      onData(list);
    },
    (error) => {
      if (isPermissionDeniedError(error) && onPermissionDenied) {
        onPermissionDenied();
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToChurchInvites(
  church: Church,
  onData: (invites: ChurchInvite[]) => void
) {
  const path = `churches/${church.id}/invites`;
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChurchInvite, 'id'>),
      }));
      list.sort((a, b) => Number(b.active) - Number(a.active));
      onData(list);
    },
    (error) => {
      if (!isPermissionDeniedError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function createChurchInvite(
  church: Church,
  user: User,
  payload: {
    label: string;
    allowedEmail: string;
    maxUses: number;
    ttlHours: number;
  }
): Promise<string> {
  const inviteId = generateInviteId();
  const path = `churches/${church.id}/invites/${inviteId}`;
  const expiresAtMs =
    payload.ttlHours > 0 ? Date.now() + payload.ttlHours * 60 * 60 * 1000 : 0;
  try {
    await setDoc(doc(db, 'churches', church.id, 'invites', inviteId), {
      ownerId: church.ownerId,
      label: payload.label.trim().slice(0, 100) || 'دعوة خادم',
      allowedEmail: payload.allowedEmail.trim().toLowerCase().slice(0, 160),
      maxUses: Math.min(100, Math.max(1, Math.round(payload.maxUses))),
      usedCount: 0,
      active: true,
      expiresAtMs,
      lastClaimedBy: '',
      lastClaimedEmail: '',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleChurchInviteActive(
  church: Church,
  inviteId: string,
  active: boolean
): Promise<void> {
  const path = `churches/${church.id}/invites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'churches', church.id, 'invites', inviteId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChurchInvite(
  church: Church,
  inviteId: string
): Promise<void> {
  const path = `churches/${church.id}/invites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'churches', church.id, 'invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToAccessRequests(
  church: Church,
  onData: (requests: AccessRequest[]) => void
) {
  const path = `churches/${church.id}/accessRequests`;
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AccessRequest, 'id'>),
      }));
      list.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return a.requesterName.localeCompare(b.requesterName, 'ar');
      });
      onData(list);
    },
    (error) => {
      if (!isPermissionDeniedError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function getMyAccessRequest(
  churchId: string,
  uid: string
): Promise<AccessRequest | null> {
  try {
    const snap = await getDoc(doc(db, 'churches', churchId, 'accessRequests', uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<AccessRequest, 'id'>) };
  } catch {
    return null;
  }
}

export async function submitAccessRequest(
  churchId: string,
  user: User,
  note: string
): Promise<AccessRequest> {
  const email = (user.email || '').trim().toLowerCase();
  const displayName = (user.displayName || email.split('@')[0] || 'خادم').trim().slice(0, 100);
  const reqRef = doc(db, 'churches', churchId, 'accessRequests', user.uid);
  await setDoc(reqRef, {
    requesterUid: user.uid,
    requesterEmail: email.slice(0, 160),
    requesterName: displayName,
    note: note.trim().slice(0, 300),
    status: 'pending',
    reviewedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const snap = await getDoc(reqRef);
  return { id: snap.id, ...(snap.data() as Omit<AccessRequest, 'id'>) };
}

export async function approveAccessRequest(
  church: Church,
  user: User,
  req: AccessRequest
): Promise<void> {
  const email = req.requesterEmail.trim().toLowerCase();
  const nextEmails = church.servantEmails.includes(email)
    ? church.servantEmails
    : [...church.servantEmails, email].slice(0, 20);

  const batch = writeBatch(db);
  batch.update(doc(db, 'churches', church.id), {
    servantEmails: nextEmails,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'churches', church.id, 'accessRequests', req.id), {
    status: 'approved',
    reviewedBy: user.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `churches/${church.id}/accessRequests/${req.id}`);
  }
}

export async function rejectAccessRequest(
  church: Church,
  user: User,
  requestId: string
): Promise<void> {
  const path = `churches/${church.id}/accessRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'churches', church.id, 'accessRequests', requestId), {
      status: 'rejected',
      reviewedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAccessRequest(
  churchId: string,
  requestId: string
): Promise<void> {
  const path = `churches/${churchId}/accessRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'churches', churchId, 'accessRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addMember(
  church: Church,
  payload: Omit<YouthMember, 'id' | 'ownerId' | 'servantEmails' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `churches/${church.id}/members/${id}`;
  try {
    await setDoc(doc(db, 'churches', church.id, 'members', id), {
      ownerId: church.ownerId,
      servantEmails: church.servantEmails,
      fullName: payload.fullName.trim().slice(0, 100),
      gender: payload.gender,
      memberCode: payload.memberCode.trim().slice(0, 24),
      phone: payload.phone.trim().slice(0, 30),
      birthDate: payload.birthDate.trim().slice(0, 20),
      group: payload.group.trim().slice(0, 60),
      address: payload.address.trim().slice(0, 160),
      confessionFather: payload.confessionFather.trim().slice(0, 100),
      assignedServant: payload.assignedServant.trim().slice(0, 100),
      notes: payload.notes.trim().slice(0, 500),
      active: payload.active,
      isDeacon: payload.gender === 'male' ? Boolean(payload.isDeacon) : false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMember(
  church: Church,
  memberId: string,
  payload: Omit<YouthMember, 'id' | 'ownerId' | 'servantEmails' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `churches/${church.id}/members/${memberId}`;
  try {
    await updateDoc(doc(db, 'churches', church.id, 'members', memberId), {
      fullName: payload.fullName.trim().slice(0, 100),
      gender: payload.gender,
      memberCode: payload.memberCode.trim().slice(0, 24),
      phone: payload.phone.trim().slice(0, 30),
      birthDate: payload.birthDate.trim().slice(0, 20),
      group: payload.group.trim().slice(0, 60),
      address: payload.address.trim().slice(0, 160),
      confessionFather: payload.confessionFather.trim().slice(0, 100),
      assignedServant: payload.assignedServant.trim().slice(0, 100),
      notes: payload.notes.trim().slice(0, 500),
      active: payload.active,
      isDeacon: payload.gender === 'male' ? Boolean(payload.isDeacon) : false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMember(church: Church, memberId: string): Promise<void> {
  const path = `churches/${church.id}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'churches', church.id, 'members', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSession(
  church: Church,
  user: User,
  payload: {
    title: string;
    date: string;
    speaker: string;
    topic: string;
    notes: string;
  }
): Promise<string> {
  const id = `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `churches/${church.id}/sessions/${id}`;
  try {
    await setDoc(doc(db, 'churches', church.id, 'sessions', id), {
      ownerId: church.ownerId,
      servantEmails: church.servantEmails,
      title: payload.title.trim().slice(0, 120),
      date: payload.date,
      speaker: payload.speaker.trim().slice(0, 100),
      topic: payload.topic.trim().slice(0, 200),
      notes: payload.notes.trim().slice(0, 500),
      status: 'open',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSession(
  church: Church,
  sessionId: string,
  payload: Partial<Pick<MeetingSession, 'title' | 'date' | 'speaker' | 'topic' | 'notes' | 'status'>>
): Promise<void> {
  const path = `churches/${church.id}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'churches', church.id, 'sessions', sessionId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSession(church: Church, sessionId: string): Promise<void> {
  const path = `churches/${church.id}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'churches', church.id, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markAttendance(
  church: Church,
  user: User,
  sessionId: string,
  member: YouthMember,
  status: AttendanceStatus,
  note: string,
  existingRecord?: AttendanceRecord
): Promise<void> {
  const recordId = `${sessionId}_${member.id}`;
  const path = `churches/${church.id}/attendance/${recordId}`;
  const ref = doc(db, 'churches', church.id, 'attendance', recordId);
  try {
    if (existingRecord) {
      await updateDoc(ref, {
        memberName: member.fullName.slice(0, 100),
        memberGender: member.gender,
        status,
        note: note.trim().slice(0, 300),
        recordedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: church.ownerId,
        servantEmails: church.servantEmails,
        sessionId,
        memberId: member.id,
        memberName: member.fullName.slice(0, 100),
        memberGender: member.gender,
        status,
        note: note.trim().slice(0, 300),
        recordedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function bulkMarkAttendance(
  church: Church,
  user: User,
  sessionId: string,
  members: YouthMember[],
  status: AttendanceStatus,
  existingMap: Map<string, AttendanceRecord>
): Promise<void> {
  const path = `churches/${church.id}/attendance`;
  try {
    const chunkSize = 350;
    for (let i = 0; i < members.length; i += chunkSize) {
      const chunk = members.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const member of chunk) {
        const recordId = `${sessionId}_${member.id}`;
        const ref = doc(db, 'churches', church.id, 'attendance', recordId);
        const existing = existingMap.get(member.id);
        if (existing) {
          batch.update(ref, {
            memberName: member.fullName.slice(0, 100),
            memberGender: member.gender,
            status,
            note: existing.note || '',
            recordedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ownerId: church.ownerId,
            servantEmails: church.servantEmails,
            sessionId,
            memberId: member.id,
            memberName: member.fullName.slice(0, 100),
            memberGender: member.gender,
            status,
            note: '',
            recordedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addVisitation(
  church: Church,
  user: User,
  payload: Omit<
    VisitationLog,
    'id' | 'ownerId' | 'servantEmails' | 'createdBy' | 'createdAt' | 'updatedAt'
  >
): Promise<string> {
  const id = `v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `churches/${church.id}/visitations/${id}`;
  try {
    await setDoc(doc(db, 'churches', church.id, 'visitations', id), {
      ownerId: church.ownerId,
      servantEmails: church.servantEmails,
      memberId: payload.memberId,
      memberName: payload.memberName.trim().slice(0, 100),
      type: payload.type,
      outcome: payload.outcome,
      servantName: payload.servantName.trim().slice(0, 100),
      visitDate: payload.visitDate,
      notes: payload.notes.trim().slice(0, 500),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteVisitation(church: Church, visitId: string): Promise<void> {
  const path = `churches/${church.id}/visitations/${visitId}`;
  try {
    await deleteDoc(doc(db, 'churches', church.id, 'visitations', visitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateChurchSettings(
  church: Church,
  user: User,
  updates: Partial<
    Pick<
      Church,
      | 'churchName'
      | 'meetingName'
      | 'meetingDay'
      | 'leadServantName'
      | 'passcodeHash'
      | 'requirePasscode'
      | 'autoLockMinutes'
      | 'absenceAlertThreshold'
      | 'groups'
      | 'servantEmails'
      | 'whatsappTemplate'
      | 'requireControlKey'
      | 'controlKeyHash'
      | 'lockdownMode'
      | 'securityEpoch'
    >
  >
): Promise<void> {
  const path = `churches/${church.id}`;
  const isOwner =
    church.ownerId === user.uid ||
    (user.email || '').trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

  const cleanUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.churchName !== undefined) cleanUpdates.churchName = updates.churchName.trim().slice(0, 120);
  if (updates.meetingName !== undefined) cleanUpdates.meetingName = updates.meetingName.trim().slice(0, 120);
  if (updates.meetingDay !== undefined) cleanUpdates.meetingDay = updates.meetingDay.trim().slice(0, 40);
  if (updates.leadServantName !== undefined) cleanUpdates.leadServantName = updates.leadServantName.trim().slice(0, 100);
  if (updates.absenceAlertThreshold !== undefined) cleanUpdates.absenceAlertThreshold = updates.absenceAlertThreshold;
  if (updates.groups !== undefined) cleanUpdates.groups = updates.groups.slice(0, 20);
  if (updates.whatsappTemplate !== undefined) cleanUpdates.whatsappTemplate = updates.whatsappTemplate.slice(0, 500);

  if (isOwner) {
    if (updates.passcodeHash !== undefined) cleanUpdates.passcodeHash = updates.passcodeHash;
    if (updates.requirePasscode !== undefined) cleanUpdates.requirePasscode = updates.requirePasscode;
    if (updates.autoLockMinutes !== undefined) cleanUpdates.autoLockMinutes = updates.autoLockMinutes;
    if (updates.servantEmails !== undefined) cleanUpdates.servantEmails = updates.servantEmails.slice(0, 20);
    if (updates.requireControlKey !== undefined) cleanUpdates.requireControlKey = updates.requireControlKey;
    if (updates.controlKeyHash !== undefined) cleanUpdates.controlKeyHash = updates.controlKeyHash;
    if (updates.lockdownMode !== undefined) cleanUpdates.lockdownMode = updates.lockdownMode;
    if (updates.securityEpoch !== undefined) cleanUpdates.securityEpoch = updates.securityEpoch;
  }

  try {
    await updateDoc(doc(db, 'churches', church.id), cleanUpdates);

    if (isOwner && updates.servantEmails) {
      const nextEmails = updates.servantEmails.slice(0, 20);
      const subcollections = ['members', 'sessions', 'attendance', 'visitations'] as const;
      for (const sub of subcollections) {
        const subSnap = await getDocs(buildScopedQuery(`churches/${church.id}/${sub}`, church));
        const docs = subSnap.docs;
        for (let i = 0; i < docs.length; i += 350) {
          const batch = writeBatch(db);
          for (const d of docs.slice(i, i + 350)) {
            batch.update(d.ref, {
              servantEmails: nextEmails,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function forceLockAllDevices(
  church: Church,
  user: User
): Promise<number> {
  const nextEpoch = (church.securityEpoch || 1) + 1;
  await updateChurchSettings(church, user, {
    securityEpoch: nextEpoch,
  });
  return nextEpoch;
}

export async function seedStarterChurchData(
  church: Church,
  user: User
): Promise<void> {
  const now = new Date();
  const formatOffsetDate = (daysAgo: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  };
  const upcomingBday1 = (() => {
    const d = new Date(now);
    d.setDate(d.getDate() + 3);
    return `2003-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const upcomingBday2 = (() => {
    const d = new Date(now);
    d.setDate(d.getDate() + 10);
    return `2004-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const sampleMembers: Array<{
    id: string;
    fullName: string;
    gender: 'male' | 'female';
    memberCode: string;
    phone: string;
    birthDate: string;
    group: string;
    address: string;
    confessionFather: string;
    assignedServant: string;
    notes: string;
    isDeacon?: boolean;
  }> = [
    {
      id: 'sample_m1',
      fullName: 'كيرلس عماد ميلاد',
      gender: 'male',
      memberCode: 'YM-101',
      phone: '01223456701',
      birthDate: upcomingBday1,
      group: church.groups[0] || 'جامعيين',
      address: 'منطقة التقسيم والكنيسة',
      confessionFather: 'أبونا يوحنا',
      assignedServant: 'أ. بيشوي عادل',
      notes: 'منسق فريق الترانيم في الاجتماع',
      isDeacon: true,
    },
    {
      id: 'sample_m2',
      fullName: 'مارينا وجيه فؤاد',
      gender: 'female',
      memberCode: 'YM-102',
      phone: '01223456702',
      birthDate: '2003-08-14',
      group: church.groups[0] || 'جامعيين',
      address: 'منطقة الملكة',
      confessionFather: 'أبونا بولس',
      assignedServant: 'تاسوني مريم',
      notes: 'مشاركة نشطة في خدمة إخوة الرب',
    },
    {
      id: 'sample_m3',
      fullName: 'فادي هاني صبحي',
      gender: 'male',
      memberCode: 'YM-103',
      phone: '01223456703',
      birthDate: '2002-05-22',
      group: church.groups[0] || 'جامعيين',
      address: 'منطقة عبد العال 1 و2',
      confessionFather: 'أبونا يوحنا',
      assignedServant: 'أ. بيشوي عادل',
      notes: 'محتاج تشجيع ومكالمة افتقاد عشان عنده امتحانات',
      isDeacon: false,
    },
    {
      id: 'sample_m4',
      fullName: 'دميانة مينا جرجس',
      gender: 'female',
      memberCode: 'YM-104',
      phone: '01223456704',
      birthDate: upcomingBday2,
      group: church.groups[0] || 'جامعيين',
      address: 'منطقة التقسيم والكنيسة',
      confessionFather: 'أبونا مرقس',
      assignedServant: 'تاسوني سارة',
      notes: '',
    },
    {
      id: 'sample_m5',
      fullName: 'أبانوب أشرف لمعي',
      gender: 'male',
      memberCode: 'YM-105',
      phone: '01223456705',
      birthDate: '2007-11-03',
      group: church.groups[0] || 'جامعيين',
      address: 'منطقة أبو زيد',
      confessionFather: 'أبونا مرقس',
      assignedServant: 'أ. مينا سمير',
      notes: 'مواظب في الاجتماع',
      isDeacon: true,
    },
    {
      id: 'sample_m6',
      fullName: 'يوستينا ناجي كمال',
      gender: 'female',
      memberCode: 'YM-106',
      phone: '01223456706',
      birthDate: '2007-02-19',
      group: church.groups[1] || 'خريجين',
      address: 'منطقة عبد العال 1 و2',
      confessionFather: 'أبونا بولس',
      assignedServant: 'تاسوني مريم',
      notes: 'غايبة آخر أسبوعين لظروف عائلية',
    },
    {
      id: 'sample_m7',
      fullName: 'بولا سامح رياض',
      gender: 'male',
      memberCode: 'YM-107',
      phone: '01223456707',
      birthDate: '1999-09-28',
      group: church.groups[1] || 'خريجين',
      address: 'منطقة الملكة',
      confessionFather: 'أبونا يوحنا',
      assignedServant: 'أ. بيشوي عادل',
      notes: 'مهندس برمجيات - يخدم في التنظيم',
      isDeacon: false,
    },
    {
      id: 'sample_m8',
      fullName: 'فيرينا عاطف شاكر',
      gender: 'female',
      memberCode: 'YM-108',
      phone: '01223456708',
      birthDate: '2000-04-12',
      group: church.groups[1] || 'خريجين',
      address: 'خارج المناطق دي',
      confessionFather: 'أبونا مرقس',
      assignedServant: 'تاسوني سارة',
      notes: '',
    },
    {
      id: 'sample_m9',
      fullName: 'يوسف ماجد نصيف',
      gender: 'male',
      memberCode: 'YM-109',
      phone: '01223456709',
      birthDate: '2004-06-15',
      group: church.groups[0] || 'جامعيين',
      address: 'منطقة أبو زيد',
      confessionFather: 'أبونا بولس',
      assignedServant: 'أ. مينا سمير',
      notes: '',
      isDeacon: false,
    },
    {
      id: 'sample_m10',
      fullName: 'إيريني روماني فوزي',
      gender: 'female',
      memberCode: 'YM-110',
      phone: '01223456710',
      birthDate: '2005-01-30',
      group: church.groups[1] || 'خريجين',
      address: 'خارج المناطق دي',
      confessionFather: 'أبونا يوحنا',
      assignedServant: 'تاسوني مريم',
      notes: '',
    },
  ];

  const sampleSessions = [
    {
      id: 'sample_s1',
      title: 'اجتماع الشباب الأسبوعي',
      date: formatOffsetDate(21),
      speaker: 'أبونا يوحنا عزت',
      topic: 'إزاي نسمع صوت ربنا في زحمة الدنيا؟',
      notes: 'حضور حلو ومناقشة مفتوحة',
    },
    {
      id: 'sample_s2',
      title: 'اجتماع الشباب الأسبوعي',
      date: formatOffsetDate(14),
      speaker: 'أ. بيشوي عادل',
      topic: 'دراسة في رسالة فيلبي: الفرح الحقيقي',
      notes: '',
    },
    {
      id: 'sample_s3',
      title: 'اجتماع الشباب الأسبوعي',
      date: formatOffsetDate(7),
      speaker: 'د. مينا نبيل',
      topic: 'بناء العلاقات المسيحية السليمة',
      notes: 'وزعنا استبيان أنشطة الصيف',
    },
    {
      id: 'sample_s4',
      title: 'اجتماع الشباب الأسبوعي',
      date: getTodayIso(),
      speaker: 'أبونا مرقس بطرس',
      topic: 'قوة الصلاة الشخصية في وسط ضغوط اليوم',
      notes: 'اجتماع النهارده مفتوح للتسجيل',
    },
  ];

  const batch1 = writeBatch(db);
  for (const m of sampleMembers) {
    batch1.set(doc(db, 'churches', church.id, 'members', m.id), {
      ownerId: church.ownerId,
      servantEmails: church.servantEmails,
      fullName: m.fullName,
      gender: m.gender,
      memberCode: m.memberCode,
      phone: m.phone,
      birthDate: m.birthDate,
      group: m.group,
      address: m.address,
      confessionFather: m.confessionFather,
      assignedServant: m.assignedServant,
      notes: m.notes,
      active: true,
      isDeacon: m.gender === 'male' ? Boolean(m.isDeacon) : false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const s of sampleSessions) {
    batch1.set(doc(db, 'churches', church.id, 'sessions', s.id), {
      ownerId: church.ownerId,
      servantEmails: church.servantEmails,
      title: s.title,
      date: s.date,
      speaker: s.speaker,
      topic: s.topic,
      notes: s.notes,
      status: 'open',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch1.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `churches/${church.id}`);
  }

  const statusMatrix: Record<string, AttendanceStatus[]> = {
    sample_m1: ['present', 'present', 'present', 'present'],
    sample_m2: ['present', 'present', 'present', 'present'],
    sample_m3: ['present', 'absent', 'absent', 'absent'],
    sample_m4: ['present', 'excused', 'present', 'present'],
    sample_m5: ['absent', 'present', 'present', 'present'],
    sample_m6: ['present', 'present', 'absent', 'absent'],
    sample_m7: ['present', 'present', 'excused', 'present'],
    sample_m8: ['present', 'absent', 'present', 'absent'],
    sample_m9: ['absent', 'absent', 'absent', 'present'],
    sample_m10: ['present', 'present', 'present', 'excused'],
  };

  const batch2 = writeBatch(db);
  sampleSessions.forEach((s, sIdx) => {
    sampleMembers.forEach((m) => {
      const st = statusMatrix[m.id][sIdx];
      const recId = `${s.id}_${m.id}`;
      batch2.set(doc(db, 'churches', church.id, 'attendance', recId), {
        ownerId: church.ownerId,
        servantEmails: church.servantEmails,
        sessionId: s.id,
        memberId: m.id,
        memberName: m.fullName,
        memberGender: m.gender,
        status: st,
        note: st === 'excused' ? 'ظروف دراسة / عمل' : '',
        recordedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  });

  batch2.set(doc(db, 'churches', church.id, 'visitations', 'sample_v1'), {
    ownerId: church.ownerId,
    servantEmails: church.servantEmails,
    memberId: 'sample_m3',
    memberName: 'فادي هاني صبحي',
    type: 'call',
    outcome: 'needs_followup',
    servantName: 'أ. بيشوي عادل',
    visitDate: formatOffsetDate(2),
    notes: 'اتصلنا بيه واطمنا عليه، عنده امتحانات الأسبوع ده ووعد هيجي بعد ما يخلص.',
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch2.set(doc(db, 'churches', church.id, 'visitations', 'sample_v2'), {
    ownerId: church.ownerId,
    servantEmails: church.servantEmails,
    memberId: 'sample_m6',
    memberName: 'يوستينا ناجي كمال',
    type: 'whatsapp',
    outcome: 'reached',
    servantName: 'تاسوني مريم',
    visitDate: formatOffsetDate(1),
    notes: 'كلمناها على الواتساب واطمنا على البيت.',
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `churches/${church.id}`);
  }
}
