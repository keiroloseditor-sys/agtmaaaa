import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Download,
  KeyRound,
  Link2,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  PlusSquare,
  RefreshCw,
  Save,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useActionToast } from './ActionToast';
import { sha256Hex } from '../lib/utils';
import {
  approveAccessRequest,
  BOOTSTRAPPED_ADMIN_EMAIL,
  createChurchInvite,
  deleteAccessRequest,
  deleteChurchInvite,
  forceLockAllDevices,
  generateSecretControlKey,
  rejectAccessRequest,
  subscribeToAccessRequests,
  subscribeToChurchInvites,
  toggleChurchInviteActive,
  updateChurchSettings,
} from '../services/churchService';
import {
  AccessRequest,
  AttendanceRecord,
  Church,
  ChurchInvite,
  MeetingSession,
  VisitationLog,
  YouthMember,
} from '../types';

interface SettingsViewProps {
  church: Church;
  user: User;
  members: YouthMember[];
  sessions: MeetingSession[];
  attendance: AttendanceRecord[];
  visitations: VisitationLog[];
  onLockNow: () => void;
}

function getOwnerLocalKeyStorageName(churchId: string, keyHash?: string): string {
  const prefix = (keyHash || '').slice(0, 10) || 'none';
  return `owner_control_key_${churchId}_${prefix}`;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  church,
  user,
  members,
  sessions,
  attendance,
  visitations,
  onLockNow,
}) => {
  const { showToast } = useActionToast();
  const isOwner =
    church.ownerId === user.uid ||
    (user.email || '').trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

  const [churchName, setChurchName] = useState(church.churchName);
  useEffect(() => {
    setChurchName(church.churchName);
  }, [church.churchName]);
  const [meetingName, setMeetingName] = useState(church.meetingName);
  const [meetingDay, setMeetingDay] = useState(church.meetingDay);
  useEffect(() => {
    setMeetingDay(church.meetingDay);
  }, [church.meetingDay]);
  const [leadServantName, setLeadServantName] = useState(church.leadServantName);
  const [absenceAlertThreshold, setAbsenceAlertThreshold] = useState(
    church.absenceAlertThreshold
  );
  const [whatsappTemplate, setWhatsappTemplate] = useState(church.whatsappTemplate);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [generalSaved, setGeneralSaved] = useState(false);

  const [newGroupName, setNewGroupName] = useState('');
  const [savingGroups, setSavingGroups] = useState(false);

  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [requirePasscode, setRequirePasscode] = useState(church.requirePasscode);
  const [autoLockMinutes, setAutoLockMinutes] = useState(church.autoLockMinutes);
  const [securityMessage, setSecurityMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingSecurity, setSavingSecurity] = useState(false);

  // Advanced Control Center states
  const [rawOwnerControlKey, setRawOwnerControlKey] = useState<string>(() => {
    try {
      if (!church.controlKeyHash) return '';
      return localStorage.getItem(getOwnerLocalKeyStorageName(church.id, church.controlKeyHash)) || '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      if (!church.controlKeyHash) {
        setRawOwnerControlKey('');
        return;
      }
      const cached = localStorage.getItem(
        getOwnerLocalKeyStorageName(church.id, church.controlKeyHash)
      );
      if (cached) setRawOwnerControlKey(cached);
    } catch {
      // Ignore storage error
    }
  }, [church.id, church.controlKeyHash]);

  const [savingControlCenter, setSavingControlCenter] = useState(false);
  const [forcingLogout, setForcingLogout] = useState(false);
  const [copiedSecretLink, setCopiedSecretLink] = useState(false);
  const [copiedSecretKey, setCopiedSecretKey] = useState(false);

  // Controlled Invite Links
  const [invites, setInvites] = useState<ChurchInvite[]>([]);
  const [inviteLabel, setInviteLabel] = useState('');
  const [inviteAllowedEmail, setInviteAllowedEmail] = useState('');
  const [inviteMaxUses, setInviteMaxUses] = useState(1);
  const [inviteTtlHours, setInviteTtlHours] = useState(24);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  // Access Requests
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);

  const [newServantEmail, setNewServantEmail] = useState('');
  const [savingServants, setSavingServants] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!isOwner) return;
    const unsubInvites = subscribeToChurchInvites(church, setInvites);
    const unsubRequests = subscribeToAccessRequests(church, setAccessRequests);
    return () => {
      unsubInvites();
      unsubRequests();
    };
  }, [church.id, isOwner]);

  const pendingRequests = useMemo(
    () => accessRequests.filter((r) => r.status === 'pending'),
    [accessRequests]
  );

  const basePortalUrl = `${window.location.origin}${window.location.pathname}?church=${church.id}`;
  const protectedControlUrl =
    church.requireControlKey && rawOwnerControlKey
      ? `${basePortalUrl}#ck=${encodeURIComponent(rawOwnerControlKey)}`
      : basePortalUrl;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(basePortalUrl);
      setCopiedLink(true);
      showToast({
        kind: 'success',
        title: 'تم نسخ لينك اللوحة',
        subtitle: 'متاح للخدام المضافين بس',
      });
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleGenerateOrRotateControlKey = async () => {
    if (!isOwner || savingControlCenter) return;
    setSavingControlCenter(true);
    try {
      const freshKey = generateSecretControlKey();
      const keyHash = await sha256Hex(freshKey);
      const nextEpoch = (church.securityEpoch || 1) + 1;
      await updateChurchSettings(church, user, {
        requireControlKey: true,
        controlKeyHash: keyHash,
        securityEpoch: nextEpoch,
      });
      try {
        localStorage.setItem(getOwnerLocalKeyStorageName(church.id, keyHash), freshKey);
      } catch {
        // Ignore storage error
      }
      setRawOwnerControlKey(freshKey);
      showToast({
        kind: 'success',
        title: 'تم توليد مفتاح التحكم السري وتفعيله',
        subtitle: 'أي لينك قديم وقف فوراً — انسخ اللينك المحمي الجديد',
      });
    } finally {
      setSavingControlCenter(false);
    }
  };

  const handleToggleControlKeyRequirement = async () => {
    if (!isOwner || savingControlCenter) return;
    if (!church.requireControlKey && !church.controlKeyHash) {
      await handleGenerateOrRotateControlKey();
      return;
    }
    setSavingControlCenter(true);
    try {
      const next = !church.requireControlKey;
      await updateChurchSettings(church, user, {
        requireControlKey: next,
        securityEpoch: (church.securityEpoch || 1) + 1,
      });
      showToast({
        kind: 'success',
        title: next
          ? 'تم تفعيل القفل بمفتاح التحكم السري'
          : 'تم إيقاف طلب مفتاح التحكم السري',
      });
    } finally {
      setSavingControlCenter(false);
    }
  };

  const handleToggleLockdown = async () => {
    if (!isOwner || savingControlCenter) return;
    setSavingControlCenter(true);
    try {
      const nextLockdown = !church.lockdownMode;
      await updateChurchSettings(church, user, {
        lockdownMode: nextLockdown,
        securityEpoch: (church.securityEpoch || 1) + 1,
      });
      showToast({
        kind: nextLockdown ? 'absent' : 'success',
        title: nextLockdown
          ? 'تم تفعيل وضع القفل الكامل'
          : 'تم فتح البوابة للخدام تاني',
        subtitle: nextLockdown
          ? 'محدش غيرك يقدر يفتح اللوحة دلوقتي'
          : 'الخدام المصرح لهم يقدروا يدخلوا دلوقتي',
      });
    } finally {
      setSavingControlCenter(false);
    }
  };

  const handleForceLogoutAll = async () => {
    if (!isOwner || forcingLogout) return;
    setForcingLogout(true);
    try {
      await forceLockAllDevices(church, user);
      showToast({
        kind: 'success',
        title: 'تم طرد كل الجلسات المفتوحة',
        subtitle: 'أي جهاز فاتح اللوحة اتقفل ولازم يتحقق من جديد',
      });
    } finally {
      setForcingLogout(false);
    }
  };

  const handleCopyProtectedUrl = async () => {
    if (!rawOwnerControlKey) return;
    try {
      await navigator.clipboard.writeText(protectedControlUrl);
      setCopiedSecretLink(true);
      showToast({
        kind: 'success',
        title: 'تم نسخ اللينك السري المحمي',
        subtitle: 'ابعته بس للخدام الموثوقين',
      });
      setTimeout(() => setCopiedSecretLink(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyRawKey = async () => {
    if (!rawOwnerControlKey) return;
    try {
      await navigator.clipboard.writeText(rawOwnerControlKey);
      setCopiedSecretKey(true);
      showToast({
        kind: 'success',
        title: 'تم نسخ مفتاح التحكم السري',
      });
      setTimeout(() => setCopiedSecretKey(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || creatingInvite) return;
    setCreatingInvite(true);
    try {
      const inviteId = await createChurchInvite(church, user, {
        label: inviteLabel || 'دعوة خادم جديد',
        allowedEmail: inviteAllowedEmail,
        maxUses: inviteMaxUses,
        ttlHours: inviteTtlHours,
      });
      const url = buildInviteUrl(inviteId);
      try {
        await navigator.clipboard.writeText(url);
        setCopiedInviteId(inviteId);
        setTimeout(() => setCopiedInviteId(null), 2500);
      } catch {
        // Ignore clipboard failure
      }
      showToast({
        kind: 'success',
        title: 'تم إنشاء رابط الدعوة المحمي ونسخه',
        subtitle: inviteAllowedEmail ? `مقفول على: ${inviteAllowedEmail}` : `أقصى استخدام: ${inviteMaxUses}`,
      });
      setInviteLabel('');
      setInviteAllowedEmail('');
    } finally {
      setCreatingInvite(false);
    }
  };

  const buildInviteUrl = (inviteId: string) => {
    const base = `${window.location.origin}${window.location.pathname}?church=${church.id}&invite=${inviteId}`;
    if (church.requireControlKey && rawOwnerControlKey) {
      return `${base}#ck=${encodeURIComponent(rawOwnerControlKey)}`;
    }
    return base;
  };

  const handleCopyInviteUrl = async (inviteId: string) => {
    try {
      await navigator.clipboard.writeText(buildInviteUrl(inviteId));
      setCopiedInviteId(inviteId);
      showToast({
        kind: 'success',
        title: 'تم نسخ رابط الدعوة',
      });
      setTimeout(() => setCopiedInviteId(null), 2500);
    } catch {
      // Ignore
    }
  };

  const handleApproveRequest = async (req: AccessRequest) => {
    if (!isOwner || processingRequestId) return;
    setProcessingRequestId(req.id);
    try {
      await approveAccessRequest(church, user, req);
      showToast({
        kind: 'add_male',
        title: 'تمت الموافقة وإضافة الخادم',
        subtitle: req.requesterEmail,
      });
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleRejectRequest = async (req: AccessRequest) => {
    if (!isOwner || processingRequestId) return;
    setProcessingRequestId(req.id);
    try {
      await rejectAccessRequest(church, user, req.id);
      showToast({
        kind: 'absent',
        title: 'تم رفض طلب الدخول',
        subtitle: req.requesterEmail,
      });
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGeneral(true);
    setGeneralSaved(false);
    try {
      await updateChurchSettings(church, user, {
        churchName,
        meetingName,
        meetingDay,
        leadServantName,
        absenceAlertThreshold: Number(absenceAlertThreshold) || 2,
        whatsappTemplate,
      });
      setGeneralSaved(true);
      showToast({
        kind: 'success',
        title: 'تم حفظ بيانات الكنيسة والاجتماع',
        subtitle: meetingName,
      });
      setTimeout(() => setGeneralSaved(false), 3000);
    } finally {
      setSavingGeneral(false);
    }
  };

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed || church.groups.includes(trimmed) || church.groups.length >= 20) return;
    setSavingGroups(true);
    try {
      await updateChurchSettings(church, user, {
        groups: [...church.groups, trimmed],
      });
      showToast({
        kind: 'success',
        title: 'تم إضافة أسرة جديدة',
        subtitle: trimmed,
      });
      setNewGroupName('');
    } finally {
      setSavingGroups(false);
    }
  };

  const handleRemoveGroup = async (groupName: string) => {
    if (church.groups.length <= 1) return;
    setSavingGroups(true);
    try {
      await updateChurchSettings(church, user, {
        groups: church.groups.filter((g) => g !== groupName),
      });
      showToast({
        kind: 'absent',
        title: 'تم مسح الأسرة',
        subtitle: groupName,
      });
    } finally {
      setSavingGroups(false);
    }
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSecurityMessage(null);

    if (newPasscode && newPasscode.length < 4) {
      setSecurityMessage({
        type: 'error',
        text: 'باسورد الدخول لازم يكون 4 حروف أو أرقام على الأقل.',
      });
      return;
    }
    if (newPasscode && newPasscode !== confirmPasscode) {
      setSecurityMessage({
        type: 'error',
        text: 'الباسوردين مش زي بعض، اتأكد واكتبهم تاني.',
      });
      return;
    }

    setSavingSecurity(true);
    try {
      const updates: Parameters<typeof updateChurchSettings>[2] = {
        requirePasscode,
        autoLockMinutes: Number(autoLockMinutes),
      };
      if (newPasscode.trim()) {
        updates.passcodeHash = await sha256Hex(newPasscode.trim());
        updates.securityEpoch = (church.securityEpoch || 1) + 1;
      }
      await updateChurchSettings(church, user, updates);
      setNewPasscode('');
      setConfirmPasscode('');
      setSecurityMessage({
        type: 'success',
        text: 'تمام، غيرنا إعدادات الأمان وباسورد الدخول.',
      });
      showToast({
        kind: 'success',
        title: 'تم تحديث إعدادات الأمان',
      });
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleAddServantEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const email = newServantEmail.trim().toLowerCase();
    if (!email || !email.includes('@') || church.servantEmails.includes(email)) return;
    if (church.servantEmails.length >= 20) return;
    setSavingServants(true);
    try {
      await updateChurchSettings(church, user, {
        servantEmails: [...church.servantEmails, email],
      });
      showToast({
        kind: 'add_male',
        title: 'تم إضافة خادم جديد للصلاحيات',
        subtitle: email,
      });
      setNewServantEmail('');
    } finally {
      setSavingServants(false);
    }
  };

  const handleRemoveServantEmail = async (email: string) => {
    if (!isOwner || email === church.ownerEmail) return;
    setSavingServants(true);
    try {
      await updateChurchSettings(church, user, {
        servantEmails: church.servantEmails.filter((e) => e !== email),
        securityEpoch: (church.securityEpoch || 1) + 1,
      });
      showToast({
        kind: 'absent',
        title: 'تم سحب صلاحية الخادم فوراً',
        subtitle: email,
      });
    } finally {
      setSavingServants(false);
    }
  };

  const handleBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      church: {
        churchName: church.churchName,
        meetingName: church.meetingName,
        meetingDay: church.meetingDay,
        groups: church.groups,
      },
      members,
      sessions,
      attendance,
      visitations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `church_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast({
      kind: 'success',
      title: 'تم تنزيل النسخة الاحتياطية',
      subtitle: 'الملف اتحفظ عندك على الجهاز',
    });
  };

  return (
    <div className="space-y-4 sm:space-y-5 lg:space-y-6 max-w-5xl w-full">
      {/* 1. ACCESS CONTROL FORTRESS (OWNER ONLY FULL CONTROLS) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 border-t-4 border-t-[#081C38] dark:border-t-sky-500 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#081C38] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#1B5EA8] dark:text-sky-400 shrink-0" />
              <span>درع التحكم والأمان المتقدم</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              البوابة مقفولة تماماً على الخدام المصرح لهم بس. من هنا تتحكم في المفتاح السري واللينك المحمي ووضع القفل العام وطرد كل الأجهزة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${
                church.lockdownMode
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900'
                  : church.requireControlKey
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
                  : 'bg-sky-50 dark:bg-sky-950/50 text-[#1B5EA8] dark:text-sky-300 border-sky-200 dark:border-sky-900'
              }`}
            >
              {church.lockdownMode
                ? 'وضع القفل الكامل شغال'
                : church.requireControlKey
                ? 'حماية ثلاثية (جوجل + مفتاح سري + باسورد)'
                : 'بوابة مغلقة على الخدام المضافين'}
            </span>
          </div>
        </div>

        {isOwner ? (
          <>
            {/* Secret Control Key & Protected Link Box */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400" />
                    <span>مفتاح التحكم السري واللينك المحمي</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    لما يتفعل، أي خادم حتى لو معاه إيميل جوجل مصرح وباسورد الدخول، مش هيدخل غير باللينك السري أو بكتابة المفتاح ده.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={savingControlCenter}
                    onClick={() => void handleToggleControlKeyRequirement()}
                    className={`btn-lift px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                      church.requireControlKey
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-[#081C38] text-white hover:bg-[#112F5A]'
                    }`}
                  >
                    {church.requireControlKey ? 'مفعّل ✓ (اضغط للإيقاف)' : 'فعّل المفتاح السري دلوقتي'}
                  </button>

                  {church.requireControlKey && (
                    <button
                      type="button"
                      disabled={savingControlCenter}
                      onClick={() => void handleGenerateOrRotateControlKey()}
                      className="btn-lift inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${savingControlCenter ? 'animate-spin' : ''}`} />
                      <span>تغيير المفتاح (إلغاء القديم)</span>
                    </button>
                  )}
                </div>
              </div>

              {church.requireControlKey && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  {rawOwnerControlKey ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-600 dark:text-slate-400 font-medium">
                          مفتاح التحكم الحالي:
                        </span>
                        <div className="flex items-center gap-2">
                          <code
                            dir="ltr"
                            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono-tabular font-bold text-[#081C38] dark:text-sky-300 select-all"
                          >
                            {rawOwnerControlKey}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopyRawKey()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {copiedSecretKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedSecretKey ? 'اتنسخ' : 'نسخ'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div
                          dir="ltr"
                          className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300 overflow-x-auto select-all"
                        >
                          {protectedControlUrl}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyProtectedUrl()}
                          className="btn-lift inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {copiedSecretLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedSecretLink ? 'اتنسخ اللينك السري' : 'انسخ اللينك السري'}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
                      <span>
                        المفتاح السري متفعل ومشفر، بس مفتاح النسخ مش محفوظ على المتصفح ده. اضغط &quot;تغيير المفتاح&quot; عشان تعمل مفتاح ولينك جديد وتنسخه.
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleGenerateOrRotateControlKey()}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 cursor-pointer shrink-0"
                      >
                        توليد مفتاح جديد
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Emergency Controls Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  church.lockdownMode
                    ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-1">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <ShieldAlert className={`w-4 h-4 ${church.lockdownMode ? 'text-red-600' : 'text-amber-600'}`} />
                    <span>قفل البوابة مؤقتاً (وضع الطوارئ)</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    يمنع أي خادم تاني أو رابط دعوة من الدخول أو التعديل مؤقتاً — أمين الخدمة بس اللي شغال.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingControlCenter}
                  onClick={() => void handleToggleLockdown()}
                  className={`btn-lift w-full py-2 px-4 rounded-xl text-xs font-bold cursor-pointer ${
                    church.lockdownMode
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-amber-600 text-white hover:bg-amber-700'
                  }`}
                >
                  {church.lockdownMode ? 'فك القفل العام وافتح البوابة' : 'اقفل البوابة على الكل مؤقتاً'}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    <span>طرد كل الأجهزة المتصلة فوراً</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    لو شكيت إن حد فاتح اللوحة على جهاز تاني، اضغط هنا لقفل كل الجلسات فوراً (الجولة الأمنية: #{church.securityEpoch || 1}).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={forcingLogout}
                  onClick={() => void handleForceLogoutAll()}
                  className="btn-lift w-full py-2 px-4 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                >
                  {forcingLogout ? 'جاري قفل الجلسات...' : 'اقفل كل الأجهزة المفتوحة دلوقتي'}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            إعدادات التحكم المتقدم ومفاتيح الأمان وروابط الدعوة متاحة فقط لأمين الخدمة صاحب اللوحة ({church.ownerEmail}).
          </div>
        )}
      </div>

      {/* 2. CONTROLLED INVITE LINKS + PENDING ACCESS REQUESTS (OWNER ONLY) */}
      {isOwner && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {/* Controlled Invites */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400" />
                <span>روابط دعوة مؤقتة ومقيّدة ({invites.length})</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                اعمل لينك دعوة لخادم معين بمرات استخدام محددة ومدة صلاحية، وتقدر توقفه في أي لحظة.
              </p>
            </div>

            <form onSubmit={(e) => void handleCreateInvite(e)} className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  maxLength={100}
                  value={inviteLabel}
                  onChange={(e) => setInviteLabel(e.target.value)}
                  placeholder="اسم الدعوة (مثلاً: دعوة أ. مينا)"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="email"
                  dir="ltr"
                  maxLength={160}
                  value={inviteAllowedEmail}
                  onChange={(e) => setInviteAllowedEmail(e.target.value)}
                  placeholder="قفل على إيميل (اختياري)"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 font-mono-tabular"
                />
                <select
                  value={inviteMaxUses}
                  onChange={(e) => setInviteMaxUses(Number(e.target.value))}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value={1}>استخدام مرة واحدة بس (الأكثر أماناً)</option>
                  <option value={3}>3 مرات استخدام</option>
                  <option value={5}>5 مرات استخدام</option>
                  <option value={10}>10 مرات استخدام</option>
                </select>
                <select
                  value={inviteTtlHours}
                  onChange={(e) => setInviteTtlHours(Number(e.target.value))}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value={1}>صالح لمدة ساعة واحدة</option>
                  <option value={24}>صالح لمدة 24 ساعة</option>
                  <option value={168}>صالح لمدة أسبوع</option>
                  <option value={0}>صالح لحد ما توقفه بنفسك</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creatingInvite}
                className="btn-lift w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#081C38] dark:bg-[#1B5EA8] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{creatingInvite ? 'بننشئ اللينك...' : 'إنشاء ونسخ رابط دعوة محمي'}</span>
              </button>
            </form>

            {invites.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                لسه مفيش روابط دعوة منشأة.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl max-h-72 overflow-y-auto">
                {invites.map((inv) => {
                  const expired = inv.expiresAtMs > 0 && Date.now() >= inv.expiresAtMs;
                  const exhausted = inv.usedCount >= inv.maxUses;
                  const usable = inv.active && !expired && !exhausted;
                  return (
                    <div key={inv.id} className="p-3 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {inv.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5 tabular-nums">
                            <span>
                              الاستخدام: {inv.usedCount}/{inv.maxUses}
                            </span>
                            {inv.allowedEmail && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular text-[#1B5EA8] dark:text-sky-400">
                                  {inv.allowedEmail}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-bold shrink-0 ${
                            usable
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {!inv.active
                            ? 'موقوف'
                            : exhausted
                            ? 'مكتمل'
                            : expired
                            ? 'منتهي'
                            : 'نشط'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyInviteUrl(inv.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {copiedInviteId === inv.id ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedInviteId === inv.id ? 'اتنسخ' : 'نسخ اللينك'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleChurchInviteActive(church, inv.id, !inv.active)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {inv.active ? (
                            <>
                              <PauseCircle className="w-3 h-3 text-amber-600" />
                              <span>إيقاف</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3 h-3 text-emerald-600" />
                              <span>تفعيل</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteChurchInvite(church, inv.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Access Requests */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>طلبات الدخول تحت المراجعة ({pendingRequests.length})</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  أي حد يحاول يفتح لينك الكنيسة بحساب غير مصرح يقدر يبعتلك طلب، ومش بيدخل غير بعد موافقتك هنا.
                </p>
              </div>
            </div>

            {accessRequests.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                مفيش أي طلبات دخول دلوقتي.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl max-h-96 overflow-y-auto">
                {accessRequests.map((req) => (
                  <div key={req.id} className="p-3.5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {req.requesterName}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {req.requesterEmail}
                        </div>
                        {req.note && (
                          <div className="mt-1 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg">
                            &ldquo;{req.note}&rdquo;
                          </div>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          req.status === 'pending'
                            ? 'text-amber-600 dark:text-amber-400'
                            : req.status === 'approved'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {req.status === 'pending'
                          ? 'مستني موافقة'
                          : req.status === 'approved'
                          ? 'موافق عليه'
                          : 'مرفوض'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {req.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={processingRequestId === req.id}
                            onClick={() => void handleApproveRequest(req)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>موافقة وإضافة</span>
                          </button>
                          <button
                            type="button"
                            disabled={processingRequestId === req.id}
                            onClick={() => void handleRejectRequest(req)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-[11px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>رفض</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteAccessRequest(church.id, req.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-red-600 text-[11px] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>مسح</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Share Servant Dashboard Link */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#1B5EA8] rounded-2xl p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400" />
              <span>لينك لوحة الخدام</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              اللينك ده مبيفتحش غير للخدام المضافين في القايمة تحت (أو بعد موافقتك لو بعتوا طلب).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="btn-lift w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedLink ? (
              <Check className="w-4 h-4 anim-pop-in" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copiedLink ? 'اللينك اتنسخ' : 'انسخ لينك اللوحة'}</span>
          </button>
        </div>

        <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono-tabular text-xs text-slate-700 dark:text-slate-300 overflow-x-auto select-all">
          {basePortalUrl}
        </div>
      </div>

      {/* Security & Passcode */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <span>باسورد الدخول والأمان</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isOwner
                ? 'غيّر باسورد لوحة الخدام أو ظبط القفل التلقائي لو سبت الموبايل أو اللاب مفتوح.'
                : 'تغيير الباسورد متاح لأمين الخدمة صاحب الحساب بس.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLockNow}
            className="btn-lift inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>اقفل اللوحة دلوقتي</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSaveSecurity(e)} className="space-y-4">
          {securityMessage && (
            <div
              className={`p-3 rounded-xl text-xs border ${
                securityMessage.type === 'success'
                  ? 'anim-enter-up bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                  : 'anim-shake bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              }`}
            >
              {securityMessage.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                باسورد الدخول الجديد (سيبه فاضي لو مش هتغيره)
              </label>
              <input
                type="password"
                disabled={!isOwner}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                placeholder="••••••"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                اكتب الباسورد الجديد تاني للتأكيد
              </label>
              <input
                type="password"
                disabled={!isOwner}
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="••••••"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                اقفل لوحدك لو محدش استخدم الشاشة
              </label>
              <select
                disabled={!isOwner}
                value={autoLockMinutes}
                onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50"
              >
                <option value={0}>من غير قفل تلقائي</option>
                <option value={15}>بعد ربع ساعة</option>
                <option value={30}>بعد نص ساعة</option>
                <option value={60}>بعد ساعة</option>
              </select>
            </div>

            <div className="flex items-center gap-2.5 pt-1 sm:pt-5">
              <input
                id="require-passcode"
                type="checkbox"
                disabled={!isOwner}
                checked={requirePasscode}
                onChange={(e) => setRequirePasscode(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              <label
                htmlFor="require-passcode"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                اطلب باسورد الدخول كل ما حد يفتح لينك اللوحة
              </label>
            </div>
          </div>

          {isOwner && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSecurity}
                className="btn-lift inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingSecurity ? 'بنحفظ...' : 'احفظ إعدادات الأمان'}</span>
              </button>
            </div>
          )}
        </form>
      </div>

      {/* General Church & Meeting Settings */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mb-5">
          بيانات الكنيسة والاجتماع ورسالة الواتساب
        </h2>

        <form onSubmit={(e) => void handleSaveGeneral(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                اسم الكنيسة
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={churchName}
                onChange={(e) => setChurchName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                اسم الاجتماع / الخدمة
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={meetingName}
                onChange={(e) => setMeetingName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                ميعاد الاجتماع كل أسبوع
              </label>
              <select
                value={meetingDay}
                onChange={(e) => setMeetingDay(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              >
                {['الخميس', 'الجمعة', 'السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء'].map(
                  (day) => (
                    <option key={day} value={day}>
                      كل {day}
                    </option>
                  )
                )}
                {!['الخميس', 'الجمعة', 'السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء'].includes(
                  meetingDay
                ) && (
                  <option value={meetingDay}>{meetingDay}</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                اسم أمين الخدمة
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={leadServantName}
                onChange={(e) => setLeadServantName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                نبهني للافتقاد لما يغيب كام مرة ورا بعض؟
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={absenceAlertThreshold}
                onChange={(e) => setAbsenceAlertThreshold(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                رسالة الواتساب الجاهزة للافتقاد (اكتب {'{name}'} مكان الاسم و {'{meeting}'} مكان الاجتماع)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={whatsappTemplate}
                onChange={(e) => setWhatsappTemplate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            {generalSaved && (
              <span className="anim-pop-in text-xs font-medium text-emerald-700 dark:text-emerald-400">
                تمام، البيانات اتحفظت
              </span>
            )}
            <button
              type="submit"
              disabled={savingGeneral}
              className="btn-lift inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingGeneral ? 'بنحفظ...' : 'احفظ بيانات الكنيسة'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Groups / Academic Years Management */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
          السنوات الدراسية والأسَر
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          قسّم الشباب والبنات لسنوات دراسية أو مراحل (زي جامعيين وخريجين) عشان تفرزهم بسهولة وقت تسجيل الحضور.
        </p>

        <form onSubmit={(e) => void handleAddGroup(e)} className="flex flex-col sm:flex-row gap-2 mb-4">
          <input
            type="text"
            maxLength={60}
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="اكتب اسم سنة دراسية أو مرحلة جديدة..."
            className="w-full sm:flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={savingGroups || !newGroupName.trim()}
            className="btn-lift w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>ضيف</span>
          </button>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
          {church.groups
            .filter((g) => g !== 'ولاد وبنات')
            .map((g) => (
              <div key={g} className="px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-sm">
                <span className="font-medium text-slate-800 dark:text-slate-200">{g}</span>
                <button
                  type="button"
                  disabled={savingGroups || church.groups.filter((item) => item !== 'ولاد وبنات').length <= 1}
                  onClick={() => void handleRemoveGroup(g)}
                  className="btn-lift text-xs text-red-600 dark:text-red-400 hover:underline disabled:opacity-40 cursor-pointer shrink-0"
                >
                  امسح
                </button>
              </div>
            ))}
        </div>
      </div>

      {/* Authorized Co-Servants */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-1">
          <Users className="w-4 h-4 text-sky-700 dark:text-sky-400" />
          <span>الخدام اللي ليهم صلاحية يدخلوا ({church.servantEmails.length})</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          ضيف إيميل الجيميل بتاع الخدام الموثوقين هنا — أو اسحب صلاحية أي خادم في ثانية عشان يطرد تلقائياً.
        </p>

        {isOwner && (
          <form onSubmit={(e) => void handleAddServantEmail(e)} className="flex flex-col sm:flex-row gap-2 mb-4">
            <input
              type="email"
              value={newServantEmail}
              onChange={(e) => setNewServantEmail(e.target.value)}
              placeholder="servant.name@gmail.com"
              className="w-full sm:flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
            />
            <button
              type="submit"
              disabled={savingServants || !newServantEmail.trim()}
              className="btn-lift w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>ضيف خادم</span>
            </button>
          </form>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
          {church.servantEmails.map((email) => (
            <div key={email} className="px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200 break-all">
                  {email}
                </span>
                {email === church.ownerEmail && (
                  <span className="text-sky-700 dark:text-sky-400 font-semibold whitespace-nowrap">
                    · أمين الخدمة (المتحكم الرئيسي)
                  </span>
                )}
              </div>
              {isOwner && email !== church.ownerEmail && (
                <button
                  type="button"
                  disabled={savingServants}
                  onClick={() => void handleRemoveServantEmail(email)}
                  className="btn-lift inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:text-red-700 cursor-pointer shrink-0 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>سحب الصلاحية</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Mobile App Section: Android APK + iPhone Safari */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#081C38] text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-sky-300" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
              <span>تطبيق الموبايل (أندرويد وآيفون)</span>
              <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                مزامنة لحظية مع الموقع
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              نفس بيانات الموقع بتتزامن تلقائياً في نفس الثانية على تطبيق الأندرويد والآيفون.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Android APK Card */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="font-bold text-xs sm:text-sm text-[#081C38] dark:text-sky-300 flex items-center justify-between gap-2">
                <span>للأندرويد (Android APK)</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                  33 KB
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                ملف APK جاهز للكنيسة، تقدر تحمّله وتبعته للخدام على الواتساب يثبتوه مباشرة على أي موبايل أندرويد.
              </p>
            </div>
            <a
              href="/shebab-elmalak.apk"
              download="shebab-elmalak.apk"
              className="btn-lift w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#081C38] hover:bg-[#112F5A] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Download className="w-4 h-4 text-amber-300" />
              <span>تنزيل ملف APK</span>
            </a>
          </div>

          {/* iPhone Safari Card */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="font-bold text-xs sm:text-sm text-[#081C38] dark:text-sky-300 flex items-center justify-between gap-2">
                <span>للآيفون والآيباد (iPhone / Safari)</span>
                <span className="text-[10px] bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 px-2 py-0.5 rounded-full font-bold">
                  بدون متجر
                </span>
              </div>
              <ol className="space-y-1.5 text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-sky-100 dark:bg-sky-950 text-[#1B5EA8] dark:text-sky-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    افتح رابط الموقع في متصفح <strong>Safari</strong> على الآيفون.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-sky-100 dark:bg-sky-950 text-[#1B5EA8] dark:text-sky-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    اضغط زر المشاركة{' '}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-semibold text-slate-900 dark:text-white">
                      <Share2 className="w-3 h-3 text-[#1B5EA8] dark:text-sky-400" />
                      Share
                    </span>{' '}
                    أسفل الشاشة.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-sky-100 dark:bg-sky-950 text-[#1B5EA8] dark:text-sky-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    اختار{' '}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-semibold text-slate-900 dark:text-white">
                      <PlusSquare className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      إضافة إلى الشاشة الرئيسية
                    </span>{' '}
                    ثم <strong>إضافة (Add)</strong> وهينزل بأيقونة الكنيسة زي التطبيقات العادية.
                  </span>
                </li>
              </ol>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="btn-lift w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#1B5EA8] dark:text-sky-400" />
              )}
              <span>{copiedLink ? 'اللينك اتنسخ، افتحه في Safari' : 'انسخ اللينك لفتحه في Safari'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Backup Export */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            نزّل نسخة احتياطية كاملة (JSON)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            احفظ نسخة عندك على الجهاز فيها كل بيانات الشباب والاجتماعات وسجلات الحضور والافتقاد.
          </p>
        </div>
        <button
          type="button"
          onClick={handleBackupJson}
          className="btn-lift w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>نزّل النسخة الاحتياطية</span>
        </button>
      </div>
    </div>
  );
};
