import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';
import {
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronsUpDown,
  HeartHandshake,
  Home,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Phone,
  Search,
  Settings,
  Share2,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { ActionToastProvider, useActionToast } from './components/ActionToast';
import { AttendanceView } from './components/AttendanceView';
import { BrandMark } from './components/BrandMark';
import { DashboardView } from './components/DashboardView';
import { DeveloperSignature } from './components/DeveloperSignature';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MemberProfilePage } from './components/MemberProfilePage';
import { MembersView } from './components/MembersView';
import { GateAccessDeniedInfo, ServantLoginGate } from './components/ServantLoginGate';
import { SettingsView } from './components/SettingsView';
import { VisitationView } from './components/VisitationView';
import { WeeklyAndAreaBoard } from './components/WeeklyAndAreaBoard';
import { auth, googleProvider } from './lib/firebase';
import {
  buildWhatsappLink,
  computeMemberStats,
  computeSessionAnalytics,
  formatWhatsappMessage,
  getTodayIso,
} from './lib/utils';
import {
  addVisitation,
  BOOTSTRAPPED_ADMIN_EMAIL,
  findOrCreateChurchForUser,
  InviteRejectedError,
  seedStarterChurchData,
  subscribeToAttendance,
  subscribeToChurch,
  subscribeToMembers,
  subscribeToSessions,
  subscribeToVisitations,
  UnauthorizedServantError,
} from './services/churchService';
import {
  AppView,
  AttendanceRecord,
  Church,
  MeetingSession,
  VisitationLog,
  VisitationOutcome,
  VisitationType,
  YouthMember,
} from './types';

const VARIABLE_POST_GOOGLE_DURATIONS = [5, 10, 15, 20, 25, 30] as const;

function pickVariableLoadingSeconds(): number {
  const idx = Math.floor(Math.random() * VARIABLE_POST_GOOGLE_DURATIONS.length);
  return VARIABLE_POST_GOOGLE_DURATIONS[idx];
}

function isEmbeddedInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function detectInAppBrowser(): boolean {
  try {
    const ua = navigator.userAgent || '';
    return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Messenger|Telegram|Line|Snapchat|TikTok|; wv\)/i.test(
      ua
    );
  } catch {
    return false;
  }
}

function formatGoogleAuthError(err: unknown): {
  code: string;
  message: string;
  unauthorizedDomainHost: string | null;
} {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const currentHost =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'الدومين الحالي';

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('unauthorized-domain')) {
    return {
      code,
      unauthorizedDomainHost: currentHost,
      message: `جوجل وFirebase رفضوا الدخول لأن الدومين (${currentHost}) مش متضاف في قائمة النطاقات المسموح بها (Authorized Domains) للمشروع (${firebaseConfig.projectId}). ضيف الدومين في Firebase Console > Authentication > Settings > Authorized domains وجرب تاني.`,
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      unauthorizedDomainHost: null,
      message:
        'المتصفح منع فتح نافذة تسجيل دخول جوجل. اسمح بفتح النوافذ المنبثقة (Pop-ups) للموقع أو اضغط على زر الدخول بالتحويل المباشر تحت.',
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      unauthorizedDomainHost: null,
      message:
        'اتقفلت نافذة اختيار حساب جوجل قبل ما الدخول يكمل. اضغط "متابعة بحساب جوجل" وكمّل اختيار الإيميل.',
    };
  }

  if (code === 'auth/operation-not-supported-in-this-environment') {
    return {
      code,
      unauthorizedDomainHost: null,
      message:
        'المتصفح أو وضع التصفح الحالي مانع نافذة تسجيل الدخول. اتأكد إن الموقع شغال بـ https:// وافتحه في Chrome أو Safari.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      unauthorizedDomainHost: null,
      message:
        'مفيش اتصال مستقر بسيرفرات جوجل. اتأكد من الإنترنت ومن شهادة الأمان HTTPS على الاستضافة وحاول تاني.',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      unauthorizedDomainHost: null,
      message:
        'تسجيل الدخول بحساب جوجل مش متفعل في Firebase Authentication > Sign-in method للمشروع.',
    };
  }

  if (
    code === 'auth/invalid-api-key' ||
    code === 'auth/app-not-authorized' ||
    rawMessage.includes('access_denied')
  ) {
    return {
      code,
      unauthorizedDomainHost: null,
      message:
        'في رفض من إعدادات Google OAuth أو تقييد مفتاح المشروع (لو شاشة OAuth Consent Screen في وضع Testing أو مفتاح API مقيد بدومينات تانية).',
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      code,
      unauthorizedDomainHost: null,
      message: 'حساب جوجل ده متوقف في إعدادات Firebase Authentication.',
    };
  }

  return {
    code,
    unauthorizedDomainHost: null,
    message: rawMessage || 'معرفناش نسجل دخول بحساب جوجل، جرب تاني لو سمحت.',
  };
}

function MainApp() {
  const { showToast } = useActionToast();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unauthorizedDomainHost, setUnauthorizedDomainHost] = useState<string | null>(null);

  const [church, setChurch] = useState<Church | null>(null);
  const [churchLoadError, setChurchLoadError] = useState<string | null>(null);
  const [churchRetryKey, setChurchRetryKey] = useState(0);
  const [members, setMembers] = useState<YouthMember[]>([]);
  const [sessions, setSessions] = useState<MeetingSession[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [visitations, setVisitations] = useState<VisitationLog[]>([]);
  const [postGoogleTotalSeconds, setPostGoogleTotalSeconds] = useState(0);
  const [postGoogleHoldSeconds, setPostGoogleHoldSeconds] = useState(0);

  const [requestedChurchId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('church');
    } catch {
      return null;
    }
  });

  const [requestedInviteId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('invite');
    } catch {
      return null;
    }
  });

  const [initialControlKey] = useState<string>(() => {
    try {
      let key = '';
      const hash = window.location.hash || '';
      if (hash.startsWith('#')) {
        const hashParams = new URLSearchParams(hash.slice(1));
        key = hashParams.get('ck') || '';
        if (key) {
          hashParams.delete('ck');
          const nextHash = hashParams.toString();
          const nextUrl = `${window.location.pathname}${window.location.search}${nextHash ? `#${nextHash}` : ''}`;
          window.history.replaceState(null, '', nextUrl);
        }
      }
      if (!key) {
        const searchParams = new URLSearchParams(window.location.search);
        key = searchParams.get('ck') || '';
        if (key) {
          searchParams.delete('ck');
          const nextSearch = searchParams.toString();
          const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`;
          window.history.replaceState(null, '', nextUrl);
        }
      }
      return key.trim().toUpperCase();
    } catch {
      return '';
    }
  });

  const [accessDenied, setAccessDenied] = useState<GateAccessDeniedInfo | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [currentView, setCurrentView] = useState<AppView>('dashboard');
  const [selectedProfileMemberId, setSelectedProfileMemberId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [portalGroupOpen, setPortalGroupOpen] = useState(true);
  const [serviceGroupOpen, setServiceGroupOpen] = useState(true);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchText, setQuickSearchText] = useState('');

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('church_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [seeding, setSeeding] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [lockingOverlay, setLockingOverlay] = useState(false);
  const [copiedLinkToast, setCopiedLinkToast] = useState(false);

  // Quick Visitation Modal state
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [visitMemberId, setVisitMemberId] = useState('');
  const [visitType, setVisitType] = useState<VisitationType>('call');
  const [visitOutcome, setVisitOutcome] = useState<VisitationOutcome>('reached');
  const [visitServantName, setVisitServantName] = useState('');
  const [visitDate, setVisitDate] = useState(getTodayIso());
  const [visitNotes, setVisitNotes] = useState('');
  const [savingVisit, setSavingVisit] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', darkMode ? '#081933' : '#FFFFFF');
    }
    try {
      localStorage.setItem('church_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [darkMode]);

  useEffect(() => {
    let mounted = true;
    getRedirectResult(auth)
      .then((result) => {
        if (!mounted || !result?.user) return;
        const waitSeconds = pickVariableLoadingSeconds();
        setPostGoogleTotalSeconds(waitSeconds);
        setPostGoogleHoldSeconds(waitSeconds);
      })
      .catch((err) => {
        if (!mounted) return;
        const formatted = formatGoogleAuthError(err);
        setAuthError(formatted.message);
        setUnauthorizedDomainHost(formatted.unauthorizedDomainHost);
      });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setChurch(null);
        setChurchLoadError(null);
        setAccessDenied(null);
        setMembers([]);
        setSessions([]);
        setAttendance([]);
        setVisitations([]);
        setPostGoogleHoldSeconds(0);
        setPostGoogleTotalSeconds(0);
        setUnlocked(false);
      }
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!user || postGoogleHoldSeconds <= 0 || churchLoadError || accessDenied) return;
    const timer = window.setInterval(() => {
      setPostGoogleHoldSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [user, postGoogleHoldSeconds, churchLoadError, accessDenied]);

  useEffect(() => {
    if (!user) {
      setChurchLoadError(null);
      setAccessDenied(null);
      return;
    }
    let active = true;
    setChurchLoadError(null);
    setAccessDenied(null);

    findOrCreateChurchForUser(user, requestedChurchId, requestedInviteId)
      .then((loadedChurch) => {
        if (!active) return;
        const email = (user.email || '').trim().toLowerCase();
        const isCurrentOwner =
          loadedChurch.ownerId === user.uid || email === BOOTSTRAPPED_ADMIN_EMAIL;

        if (loadedChurch.lockdownMode && !isCurrentOwner) {
          sessionStorage.removeItem(`church_unlocked_${loadedChurch.id}`);
          sessionStorage.removeItem(`church_epoch_${loadedChurch.id}`);
          setChurch(null);
          setUnlocked(false);
          setPostGoogleHoldSeconds(0);
          setAccessDenied({
            kind: 'lockdown',
            message: 'أمين الخدمة فعّل وضع القفل المؤقت على البوابة. تواصل معاه لفتح الدخول.',
            churchId: loadedChurch.id,
          });
          return;
        }

        setChurch(loadedChurch);
        setChurchLoadError(null);
        setAccessDenied(null);

        const needsGateVerification =
          Boolean(loadedChurch.requirePasscode) ||
          Boolean(loadedChurch.requireControlKey && loadedChurch.controlKeyHash);

        if (!needsGateVerification) {
          sessionStorage.setItem(
            `church_epoch_${loadedChurch.id}`,
            String(loadedChurch.securityEpoch || 1)
          );
          setUnlocked(true);
        } else {
          const sessionKey = `church_unlocked_${loadedChurch.id}`;
          const epochKey = `church_epoch_${loadedChurch.id}`;
          const expectedEpoch = String(loadedChurch.securityEpoch || 1);
          if (
            sessionStorage.getItem(sessionKey) === 'true' &&
            sessionStorage.getItem(epochKey) === expectedEpoch
          ) {
            setUnlocked(true);
          } else {
            sessionStorage.removeItem(sessionKey);
            sessionStorage.removeItem(epochKey);
            setUnlocked(false);
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load church:', err);
        if (!active) return;
        setPostGoogleHoldSeconds(0);
        if (err instanceof UnauthorizedServantError) {
          setChurch(null);
          setUnlocked(false);
          setAccessDenied({
            kind: 'unauthorized',
            message:
              'حساب جوجل ده مش متسجل في قائمة خدام البوابة. اطلب من أمين الخدمة يضيف إيميلك أو يبعتلك رابط دعوة محمي، أو ابعت طلب انضمام من تحت.',
            churchId: err.churchId,
          });
          return;
        }
        if (err instanceof InviteRejectedError) {
          setChurch(null);
          setUnlocked(false);
          setAccessDenied({
            kind: 'invite_rejected',
            message: err.message,
            churchId: err.churchId,
          });
          return;
        }
        setChurchLoadError('حصلت مشكلة في الاتصال بقاعدة البيانات. اتأكد من النت واضغط "حاول تاني".');
      });

    return () => {
      active = false;
    };
  }, [user, churchRetryKey, requestedChurchId, requestedInviteId]);

  useEffect(() => {
    if (!user || !church || !unlocked) return;

    const revokeActiveSession = (denied?: GateAccessDeniedInfo) => {
      sessionStorage.removeItem(`church_unlocked_${church.id}`);
      sessionStorage.removeItem(`church_epoch_${church.id}`);
      setUnlocked(false);
      if (denied) {
        setChurch(null);
        setMembers([]);
        setSessions([]);
        setAttendance([]);
        setVisitations([]);
        setAccessDenied(denied);
      }
    };

    const unsubChurch = subscribeToChurch(
      church.id,
      (nextChurch) => {
        const email = (user.email || '').trim().toLowerCase();
        const isCurrentOwner =
          nextChurch.ownerId === user.uid || email === BOOTSTRAPPED_ADMIN_EMAIL;
        const isStillServant =
          isCurrentOwner ||
          (Array.isArray(nextChurch.servantEmails) &&
            nextChurch.servantEmails.includes(email));

        if (nextChurch.lockdownMode && !isCurrentOwner) {
          revokeActiveSession({
            kind: 'lockdown',
            message: 'أمين الخدمة فعّل وضع القفل المؤقت على البوابة. تم إغلاق الجلسة فوراً.',
            churchId: nextChurch.id,
          });
          return;
        }

        if (!isStillServant) {
          revokeActiveSession({
            kind: 'unauthorized',
            message: 'تم إيقاف صلاحية دخول هذا الحساب للوحة التحكم من قِبل أمين الخدمة.',
            churchId: nextChurch.id,
          });
          return;
        }

        const expectedEpoch = String(nextChurch.securityEpoch || 1);
        const storedEpoch = sessionStorage.getItem(`church_epoch_${nextChurch.id}`);
        const needsGate =
          Boolean(nextChurch.requirePasscode) ||
          Boolean(nextChurch.requireControlKey && nextChurch.controlKeyHash);

        if (needsGate && storedEpoch && storedEpoch !== expectedEpoch) {
          sessionStorage.removeItem(`church_unlocked_${nextChurch.id}`);
          sessionStorage.removeItem(`church_epoch_${nextChurch.id}`);
          setChurch(nextChurch);
          setUnlocked(false);
          showToast({
            kind: 'error',
            title: 'تم قفل الجلسة أمنياً',
            subtitle: 'أمين الخدمة جدد مفاتيح الأمان — أعد التحقق للمتابعة',
          });
          return;
        }

        if (storedEpoch !== expectedEpoch) {
          sessionStorage.setItem(`church_epoch_${nextChurch.id}`, expectedEpoch);
        }
        setChurch(nextChurch);
      },
      () => {
        revokeActiveSession({
          kind: 'unauthorized',
          message: 'انتهت صلاحية الوصول لهذه البوابة أو تم تفعيل القفل المؤقت.',
          churchId: church.id,
        });
      }
    );

    const onDenied = () => {
      revokeActiveSession({
        kind: 'unauthorized',
        message: 'انتهت صلاحية الوصول لبيانات الخدمة.',
        churchId: church.id,
      });
    };

    const unsubMembers = subscribeToMembers(church, user, setMembers, onDenied);
    const unsubSessions = subscribeToSessions(church, user, setSessions, onDenied);
    const unsubAttendance = subscribeToAttendance(church, user, setAttendance, onDenied);
    const unsubVisitations = subscribeToVisitations(church, user, setVisitations, onDenied);

    return () => {
      unsubChurch();
      unsubMembers();
      unsubSessions();
      unsubAttendance();
      unsubVisitations();
    };
  }, [user, church?.id, unlocked, showToast]);

  useEffect(() => {
    const hasGate =
      Boolean(church?.requirePasscode) ||
      Boolean(church?.requireControlKey && church?.controlKeyHash);
    if (!unlocked || !church || !hasGate || church.autoLockMinutes <= 0) {
      return;
    }
    let timerId: number;
    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        sessionStorage.removeItem(`church_unlocked_${church.id}`);
        sessionStorage.removeItem(`church_epoch_${church.id}`);
        setUnlocked(false);
      }, church.autoLockMinutes * 60 * 1000);
    };

    const events = ['mousedown', 'keydown', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, resetTimer));
    resetTimer();

    return () => {
      window.clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [unlocked, church]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    setUnauthorizedDomainHost(null);

    if (detectInAppBrowser()) {
      setAuthError(
        'جوجل بيرفض تسجيل الدخول جوه متصفح واتساب أو فيسبوك أو انستجرام. افتح اللينك في متصفح Chrome أو Safari بره التطبيق عشان يدخلك بحساب جوجل.'
      );
      setAuthLoading(false);
      return;
    }

    try {
      await signInWithPopup(auth, googleProvider);
      const waitSeconds = pickVariableLoadingSeconds();
      setPostGoogleTotalSeconds(waitSeconds);
      setPostGoogleHoldSeconds(waitSeconds);
    } catch (err) {
      const formatted = formatGoogleAuthError(err);
      if (
        (formatted.code === 'auth/popup-blocked' ||
          formatted.code === 'auth/operation-not-supported-in-this-environment') &&
        !isEmbeddedInIframe()
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const redirectFormatted = formatGoogleAuthError(redirectErr);
          setAuthError(redirectFormatted.message);
          setUnauthorizedDomainHost(redirectFormatted.unauthorizedDomainHost);
          return;
        }
      }
      setAuthError(formatted.message);
      setUnauthorizedDomainHost(formatted.unauthorizedDomainHost);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleGoogleRedirectSignIn = useCallback(async () => {
    if (isEmbeddedInIframe()) return;
    setAuthLoading(true);
    setAuthError(null);
    setUnauthorizedDomainHost(null);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const formatted = formatGoogleAuthError(err);
      setAuthError(formatted.message);
      setUnauthorizedDomainHost(formatted.unauthorizedDomainHost);
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setSigningOut(true);
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    setPostGoogleHoldSeconds(0);
    setPostGoogleTotalSeconds(0);
    try {
      await new Promise((r) => setTimeout(r, 420));
      if (church) {
        sessionStorage.removeItem(`church_unlocked_${church.id}`);
        sessionStorage.removeItem(`church_epoch_${church.id}`);
      }
      setAccessDenied(null);
      await signOut(auth);
      showToast({
        kind: 'success',
        title: 'تم تسجيل الخروج بنجاح',
        subtitle: 'مستنيينك في الخدمة الجاية',
      });
    } finally {
      setSigningOut(false);
    }
  }, [church, showToast]);

  const handleUnlock = useCallback(() => {
    if (church) {
      sessionStorage.setItem(`church_unlocked_${church.id}`, 'true');
      sessionStorage.setItem(
        `church_epoch_${church.id}`,
        String(church.securityEpoch || 1)
      );
    }
    setUnlocked(true);
    showToast({
      kind: 'success',
      title: 'أهلاً بيك في لوحة الخدام',
      subtitle: church?.meetingName,
    });
  }, [church, showToast]);

  const handleLockNow = useCallback(() => {
    setLockingOverlay(true);
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    window.setTimeout(() => {
      if (church) {
        sessionStorage.removeItem(`church_unlocked_${church.id}`);
        sessionStorage.removeItem(`church_epoch_${church.id}`);
      }
      setUnlocked(false);
      setLockingOverlay(false);
      showToast({
        kind: 'success',
        title: 'تم قفل اللوحة بباسورد الدخول',
      });
    }, 380);
  }, [church, showToast]);

  const handleSeedSampleData = useCallback(async () => {
    if (!church || !user) return;
    setSeeding(true);
    try {
      await seedStarterChurchData(church, user);
      showToast({
        kind: 'success',
        title: 'تم تنزيل البيانات التجريبية',
        subtitle: 'تقدر تجرب الحضور والإحصائيات دلوقتي',
      });
    } finally {
      setSeeding(false);
    }
  }, [church, user, showToast]);

  const openVisitationModal = useCallback(
    (member?: YouthMember) => {
      setVisitMemberId(member?.id || members[0]?.id || '');
      setVisitType('call');
      setVisitOutcome('reached');
      setVisitServantName(user?.displayName || church?.leadServantName || 'خادم الاجتماع');
      setVisitDate(getTodayIso());
      setVisitNotes('');
      setVisitModalOpen(true);
    },
    [members, user, church]
  );

  const handleSaveVisitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!church || !user || !visitMemberId) return;
    const target = members.find((m) => m.id === visitMemberId);
    if (!target) return;

    setSavingVisit(true);
    try {
      await addVisitation(church, user, {
        memberId: target.id,
        memberName: target.fullName,
        type: visitType,
        outcome: visitOutcome,
        servantName: visitServantName || 'خادم الاجتماع',
        visitDate,
        notes: visitNotes,
      });
      setVisitModalOpen(false);
      showToast({
        kind: 'visitation',
        title: 'تم تسجيل الافتقاد بنجاح',
        subtitle: target.fullName,
      });
    } finally {
      setSavingVisit(false);
    }
  };

  const handleCopyDashboardLink = async () => {
    if (!church) return;
    const url = `${window.location.origin}${window.location.pathname}?church=${church.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLinkToast(true);
      showToast({
        kind: 'success',
        title: 'تم نسخ لينك الداشبورد',
        subtitle: 'تقدر تبعته لباقي الخدام دلوقتي',
      });
      setTimeout(() => setCopiedLinkToast(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  // Real sidebar metrics computed from live Firestore state
  const urgentFollowUpCount = useMemo(() => {
    if (!church) return 0;
    const stats = computeMemberStats(
      members,
      sessions,
      attendance,
      church.absenceAlertThreshold
    );
    return stats.filter((s) => s.needsFollowUp).length;
  }, [church, members, sessions, attendance]);

  const latestAttendanceRate = useMemo(() => {
    if (sessions.length === 0) return null;
    const analytics = computeSessionAnalytics(sessions, members, attendance);
    const withData = analytics.filter((s) => s.present + s.absent + s.excused > 0);
    if (withData.length === 0) return null;
    return withData[withData.length - 1].rate;
  }, [sessions, members, attendance]);

  const activeMemberCount = useMemo(
    () => members.filter((m) => m.active).length,
    [members]
  );

  const quickSearchResults = useMemo(() => {
    const q = quickSearchText.trim().toLowerCase();
    if (!q) return members.slice(0, 6);
    return members
      .filter(
        (m) =>
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          m.phone.includes(q) ||
          m.group.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [members, quickSearchText]);

  const portalNavItems = useMemo(
    () => [
      {
        id: 'dashboard' as AppView,
        label: 'الرئيسية',
        icon: <Home className="w-4 h-4" />,
        badge: null,
        badgeTone: 'white' as const,
      },
      {
        id: 'visitations' as AppView,
        label: 'الافتقاد والمتابعة',
        icon: <HeartHandshake className="w-4 h-4" />,
        badge: urgentFollowUpCount > 0 ? String(urgentFollowUpCount) : null,
        badgeTone: 'white' as const,
      },
    ],
    [urgentFollowUpCount]
  );

  const serviceNavItems = useMemo(
    () => [
      {
        id: 'attendance' as AppView,
        label: 'الحضور والغياب',
        icon: <CalendarCheck className="w-4 h-4" />,
        badge: latestAttendanceRate !== null ? `${latestAttendanceRate}%` : null,
        badgeTone: 'emerald' as const,
      },
      {
        id: 'weekly_report' as AppView,
        label: 'سجل الأسابيع والمناطق',
        icon: <CalendarDays className="w-4 h-4" />,
        badge: sessions.length > 0 ? String(sessions.length) : null,
        badgeTone: 'slate' as const,
      },
      {
        id: 'members' as AppView,
        label: 'الشباب والبنات',
        icon: <Users className="w-4 h-4" />,
        badge: activeMemberCount > 0 ? String(activeMemberCount) : null,
        badgeTone: 'slate' as const,
      },
      {
        id: 'settings' as AppView,
        label: 'الإعدادات والباسورد',
        icon: <Settings className="w-4 h-4" />,
        badge: null,
        badgeTone: 'slate' as const,
      },
    ],
    [latestAttendanceRate, sessions.length, activeMemberCount]
  );

  const selectedProfileMember = useMemo(
    () =>
      selectedProfileMemberId
        ? members.find((m) => m.id === selectedProfileMemberId) || null
        : null,
    [members, selectedProfileMemberId]
  );

  const currentTitle = selectedProfileMember
    ? `ملف: ${selectedProfileMember.fullName}`
    : [...portalNavItems, ...serviceNavItems].find((n) => n.id === currentView)?.label || 'الرئيسية';

  const servantDisplayName = user?.displayName || church?.leadServantName || 'خادم الاجتماع';
  const servantInitial = servantDisplayName.trim().charAt(0);

  if (!authReady) {
    return (
      <div
        dir="rtl"
        className="min-h-screen portal-canvas-bg flex items-center justify-center p-6"
      >
        <div className="anim-enter-scale bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 border-t-4 border-t-[#1B5EA8] rounded-2xl p-8 max-w-sm w-full text-center shadow-md space-y-5">
          <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#1B5EA8] animate-spin" />
            <div className="w-12 h-12 rounded-full bg-[#081C38] flex items-center justify-center">
              <BrandMark className="w-10 h-10" />
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-display text-base font-bold text-[#081C38] dark:text-slate-100">
              بوابة خدمة الشباب
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              بنحمل بيانات الجلسة ونظام الحضور والغياب...
            </div>
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="anim-progress-indeterminate w-1/2 h-full rounded-full bg-gradient-to-l from-[#1B5EA8] to-sky-400" />
          </div>
        </div>
      </div>
    );
  }

  if (!user || !church || !unlocked || postGoogleHoldSeconds > 0) {
    return (
      <ServantLoginGate
        user={user}
        church={church}
        authLoading={authLoading}
        authError={authError}
        unauthorizedDomainHost={unauthorizedDomainHost}
        authSettingsUrl={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
        churchLoadError={churchLoadError}
        accessDenied={accessDenied}
        hasInviteParam={Boolean(requestedInviteId)}
        initialControlKey={initialControlKey}
        postGoogleHoldSeconds={postGoogleHoldSeconds}
        postGoogleTotalSeconds={postGoogleTotalSeconds}
        onRetryLoadChurch={() => setChurchRetryKey((k) => k + 1)}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleRedirectSignIn={
          !isEmbeddedInIframe() && !unauthorizedDomainHost ? handleGoogleRedirectSignIn : undefined
        }
        onSignOut={handleSignOut}
        onUnlock={handleUnlock}
        darkMode={darkMode}
        onToggleDarkMode={setDarkMode}
      />
    );
  }

  const renderSidebarContent = (isMobile = false) => (
    <>
      {/* Sidebar Header */}
      <div className="h-[68px] px-5 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark className="w-10 h-10" />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-white truncate">
              {church.meetingName}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {church.churchName}
            </div>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Collapsible Navigation Groups */}
      <div className="flex-1 px-3.5 py-5 space-y-5 overflow-y-auto">
        {/* Group 1: Portal */}
        <div>
          <button
            type="button"
            onClick={() => setPortalGroupOpen((prev) => !prev)}
            className="w-full px-2 mb-2.5 flex items-center gap-2 text-[11px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <span>بوابتك</span>
            <span className="flex-1 h-px bg-white/10" aria-hidden="true" />
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                portalGroupOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div
            className={`grid transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              portalGroupOpen
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <nav className="overflow-hidden space-y-1.5 py-0.5">
              {portalNavItems.map((item) => {
                const active = currentView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedProfileMemberId(null);
                      setCurrentView(item.id);
                      if (isMobile) setMobileMenuOpen(false);
                    }}
                    className={`group relative w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1B5EA8] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white hover:-translate-x-0.5'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="anim-pop-in absolute right-1 top-2 bottom-2 w-1 rounded-full bg-sky-300"
                      />
                    )}
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className={`transition-transform duration-200 ${
                          active ? 'scale-110' : 'group-hover:scale-110'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        key={item.badge}
                        className="anim-pop-in px-2 py-0.5 rounded-full text-[11px] font-bold font-mono-tabular shrink-0 bg-white text-[#0A1D37]"
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Group 2: Service & Follow-up */}
        <div>
          <button
            type="button"
            onClick={() => setServiceGroupOpen((prev) => !prev)}
            className="w-full px-2 mb-2.5 flex items-center gap-2 text-[11px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <span>الخدمة والمتابعة</span>
            <span className="flex-1 h-px bg-white/10" aria-hidden="true" />
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                serviceGroupOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div
            className={`grid transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              serviceGroupOpen
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <nav className="overflow-hidden space-y-1.5 py-0.5">
              {serviceNavItems.map((item) => {
                const active = currentView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedProfileMemberId(null);
                      setCurrentView(item.id);
                      if (isMobile) setMobileMenuOpen(false);
                    }}
                    className={`group relative w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1B5EA8] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white hover:-translate-x-0.5'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="anim-pop-in absolute right-1 top-2 bottom-2 w-1 rounded-full bg-sky-300"
                      />
                    )}
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className={`transition-transform duration-200 ${
                          active ? 'scale-110' : 'group-hover:scale-110'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        key={item.badge}
                        className={`anim-pop-in px-2 py-0.5 rounded-full text-[11px] font-bold font-mono-tabular shrink-0 ${
                          item.badgeTone === 'emerald'
                            ? 'bg-emerald-900/90 text-emerald-300 border border-emerald-700/60'
                            : 'bg-white/12 text-slate-200'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </div>

      {/* Bottom Servant Account Bar */}
      <div className="p-3 border-t border-white/10 relative shrink-0">
        {accountMenuOpen && (
          <div className="anim-enter-scale mb-2 rounded-xl bg-[#0E294D] border border-white/15 p-1.5 space-y-1 shadow-lg">
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                void handleCopyDashboardLink();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-sky-300" />
              <span>{copiedLinkToast ? 'اللينك اتنسخ!' : 'انسخ لينك الداشبورد'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                if (isMobile) setMobileMenuOpen(false);
                handleLockNow();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-amber-300" />
              <span>اقفل اللوحة بباسورد</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-red-300 hover:bg-red-500/15 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setAccountMenuOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/8 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={servantDisplayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover ring-1 ring-white/30 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#1B5EA8] border border-white/25 flex items-center justify-center text-xs font-bold text-white shrink-0">
                {servantInitial}
              </div>
            )}
            <div className="text-right min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {servantDisplayName}
              </div>
              <div className="text-[10px] text-slate-400 truncate font-mono-tabular">
                {user.email}
              </div>
            </div>
          </div>
          <ChevronsUpDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>
    </>
  );

  return (
    <div
      dir="rtl"
      className="anim-fade-in min-h-screen portal-canvas-bg text-slate-900 dark:text-slate-100 flex"
    >
      {/* Desktop Deep Navy Sidebar with Smooth Slide Toggle */}
      <aside
        aria-hidden={sidebarHidden}
        className={`no-print hidden lg:flex lg:w-[268px] lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 bg-[#081C38] border-l border-[#132E54] z-30 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          sidebarHidden ? 'translate-x-full opacity-0 pointer-events-none' : 'translate-x-0 opacity-100'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="anim-backdrop-in fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="anim-drawer-right relative w-72 max-w-[84vw] bg-[#081C38] h-full flex flex-col border-l border-[#132E54] z-10">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          sidebarHidden ? 'lg:pr-0' : 'lg:pr-[268px]'
        }`}
      >
        {/* Top White Portal Header Bar */}
        <header className="no-print h-16 px-3 sm:px-6 lg:px-8 bg-white/95 dark:bg-[#0B192E]/95 backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-20">
          {/* Right Side (RTL Start): Hide/Show Sidebar Button + Page Context */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="افتح القائمة"
              className="btn-lift lg:hidden p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-[#0F2942] dark:text-slate-200 cursor-pointer shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarHidden((prev) => !prev)}
              className="btn-lift hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0F2942] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              {sidebarHidden ? (
                <>
                  <PanelRightOpen className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400 anim-pop-in" />
                  <span>إظهار القائمة</span>
                </>
              ) : (
                <>
                  <PanelRightClose className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400 anim-pop-in" />
                  <span>إخفاء القائمة</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 font-medium hidden sm:inline whitespace-nowrap">
                بوابتك
              </span>
              <span
                className="text-slate-300 dark:text-slate-600 hidden sm:inline"
                aria-hidden="true"
              >
                /
              </span>
              <h1
                key={currentTitle}
                className="anim-view-enter font-display font-bold text-sm sm:text-base text-[#0F2942] dark:text-slate-100 truncate"
              >
                {currentTitle}
              </h1>
            </div>
          </div>

          {/* Left Side (RTL End): Search, Share Link, Theme Segmented Switch */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              aria-label="بحث سريع في الشباب"
              title="بحث سريع في الشباب"
              className="btn-lift p-2 sm:p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => void handleCopyDashboardLink()}
              className="btn-lift inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              {copiedLinkToast ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 anim-pop-in" />
                  <span>اتنسخ</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="sm:hidden">مشاركة</span>
                  <span className="hidden sm:inline">مشاركة اللينك</span>
                </>
              )}
            </button>

            {/* Segmented Control matching top-left switch in reference */}
            <div className="flex items-center p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setDarkMode(false)}
                aria-label="الوضع الفاتح"
                className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  !darkMode
                    ? 'bg-white text-[#0F2942] shadow-xs border border-slate-200/80'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className={`w-3.5 h-3.5 ${!darkMode ? 'anim-pop-in' : ''}`} />
                <span>فاتح</span>
              </button>
              <button
                type="button"
                onClick={() => setDarkMode(true)}
                aria-label="الوضع الغامق"
                className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-[#1B5EA8] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Moon className={`w-3.5 h-3.5 ${darkMode ? 'anim-pop-in' : ''}`} />
                <span>غامق</span>
              </button>
            </div>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-3 sm:p-5 lg:p-7 max-w-[1380px] w-full mx-auto">
          <div
            key={selectedProfileMember ? `profile-${selectedProfileMember.id}` : currentView}
            className="anim-view-enter"
          >
            {selectedProfileMember ? (
              <MemberProfilePage
                church={church}
                member={selectedProfileMember}
                members={members}
                sessions={sessions}
                attendance={attendance}
                visitations={visitations}
                onBack={() => setSelectedProfileMemberId(null)}
                onQuickVisitation={openVisitationModal}
              />
            ) : (
              <>
                {currentView === 'dashboard' && (
                  <DashboardView
                    church={church}
                    user={user}
                    members={members}
                    sessions={sessions}
                    attendance={attendance}
                    visitations={visitations}
                    onNavigate={(view) => {
                      setSelectedProfileMemberId(null);
                      setCurrentView(view);
                    }}
                    onQuickVisitation={openVisitationModal}
                    onSeedSampleData={handleSeedSampleData}
                    seeding={seeding}
                  />
                )}

                {currentView === 'attendance' && (
                  <AttendanceView
                    church={church}
                    user={user}
                    members={members}
                    sessions={sessions}
                    attendance={attendance}
                    onNavigateToMembers={() => {
                      setSelectedProfileMemberId(null);
                      setCurrentView('members');
                    }}
                  />
                )}

                {currentView === 'weekly_report' && (
                  <WeeklyAndAreaBoard
                    church={church}
                    members={members}
                    sessions={sessions}
                    attendance={attendance}
                    onNavigate={(view) => {
                      setSelectedProfileMemberId(null);
                      setCurrentView(view);
                    }}
                    onOpenMemberProfile={(id) => {
                      setSelectedProfileMemberId(id);
                    }}
                  />
                )}

                {currentView === 'members' && (
                  <MembersView
                    church={church}
                    members={members}
                    sessions={sessions}
                    attendance={attendance}
                    onOpenMemberProfile={(id) => {
                      setSelectedProfileMemberId(id);
                      setCurrentView('members');
                    }}
                    onSeedSampleData={handleSeedSampleData}
                    seeding={seeding}
                  />
                )}

                {currentView === 'visitations' && (
                  <VisitationView
                    church={church}
                    members={members}
                    sessions={sessions}
                    attendance={attendance}
                    visitations={visitations}
                    onOpenNewVisitation={openVisitationModal}
                  />
                )}

                {currentView === 'settings' && (
                  <SettingsView
                    church={church}
                    user={user}
                    members={members}
                    sessions={sessions}
                    attendance={attendance}
                    visitations={visitations}
                    onLockNow={handleLockNow}
                  />
                )}
              </>
            )}
          </div>
        </main>

        {/* Developer Footer Credit */}
        <footer className="no-print px-3 sm:px-5 lg:px-7 pb-5 max-w-[1380px] w-full mx-auto">
          <DeveloperSignature />
        </footer>
      </div>

      {/* Quick Search Youth Modal */}
      {quickSearchOpen && (
        <div
          className="anim-backdrop-in fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center p-4 pt-16 sm:pt-24"
          onClick={() => setQuickSearchOpen(false)}
        >
          <div
            className="anim-modal-in bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={quickSearchText}
                onChange={(e) => setQuickSearchText(e.target.value)}
                placeholder="ابحث عن أي شاب أو بنت بالاسم أو الكود أو الموبايل..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setQuickSearchOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {quickSearchResults.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  مفيش حد بالاسم أو الكود ده.
                </div>
              ) : (
                quickSearchResults.map((m) => {
                  const waUrl = buildWhatsappLink(
                    m.phone,
                    formatWhatsappMessage(church.whatsappTemplate, m.fullName, church.meetingName)
                  );
                  return (
                    <div
                      key={m.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setQuickSearchOpen(false);
                          setSelectedProfileMemberId(m.id);
                          setCurrentView('members');
                        }}
                        className="min-w-0 flex-1 text-right cursor-pointer group"
                      >
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-[#1B5EA8] dark:group-hover:text-sky-400">
                          {m.fullName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                          <span className="font-mono-tabular">{m.memberCode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{m.group}</span>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {m.phone && (
                          <a
                            href={`tel:${m.phone}`}
                            title="اتصل"
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="واتساب"
                            className="p-2 rounded-lg border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setQuickSearchOpen(false);
                            openVisitationModal(m);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#1B5EA8] text-white text-xs font-medium cursor-pointer"
                        >
                          افتقاد
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex justify-between items-center text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                إجمالي المسجلين: {members.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setQuickSearchOpen(false);
                  setSelectedProfileMemberId(null);
                  setCurrentView('members');
                }}
                className="text-[#1B5EA8] dark:text-sky-400 font-semibold hover:underline cursor-pointer"
              >
                افتح جدول الشباب والبنات كله
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Visitation Log Modal */}
      {visitModalOpen && (
        <div className="anim-backdrop-in fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="anim-modal-in bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                سجّل متابعة افتقاد
              </h3>
              <button
                type="button"
                onClick={() => setVisitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveVisitation(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  الشاب / الشابة *
                </label>
                <select
                  required
                  value={visitMemberId}
                  onChange={(e) => setVisitMemberId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.group})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    اتواصلت معاه إزاي؟
                  </label>
                  <select
                    value={visitType}
                    onChange={(e) => setVisitType(e.target.value as VisitationType)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="call">مكالمة تليفون</option>
                    <option value="visit">زيارة في البيت</option>
                    <option value="whatsapp">رسالة واتساب</option>
                    <option value="prayer">صلاة ومتابعة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    إيه اللي حصل؟
                  </label>
                  <select
                    value={visitOutcome}
                    onChange={(e) => setVisitOutcome(e.target.value as VisitationOutcome)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="reached">اطمنا عليه</option>
                    <option value="needs_followup">محتاج نسأل عليه تاني</option>
                    <option value="no_answer">مردش</option>
                    <option value="resolved">الحمد لله رجع الاجتماع</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    اسم الخادم *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={visitServantName}
                    onChange={(e) => setVisitServantName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    التاريخ *
                  </label>
                  <input
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات الافتقاد
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  placeholder="اكتب إيه اللي حصل في المكالمة أو الزيارة..."
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVisitModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingVisit}
                  className="px-5 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] disabled:opacity-60 cursor-pointer"
                >
                  {savingVisit ? 'بنحفظ...' : 'احفظ المتابعة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Sign-out / Lock Animated Transition Overlay */}
      {(signingOut || lockingOverlay) && (
        <div className="anim-backdrop-in fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="anim-enter-scale bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#1B5EA8] rounded-2xl p-7 max-w-xs w-full text-center shadow-2xl space-y-4">
            <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#1B5EA8] animate-spin" />
              <div
                className={`anim-pop-in w-10 h-10 rounded-full flex items-center justify-center ${
                  signingOut
                    ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                }`}
              >
                {signingOut ? <LogOut className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-display text-sm font-bold text-[#081C38] dark:text-slate-100">
                {signingOut ? 'جاري تسجيل الخروج...' : 'بنقفل اللوحة بباسورد...'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {signingOut ? 'بنشيل جلسة الدخول بأمان' : 'محدش هيقدر يفتحها غير بالباسورد'}
              </div>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="anim-progress-fill w-full h-full bg-[#1B5EA8] rounded-full" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ActionToastProvider>
        <MainApp />
      </ActionToastProvider>
    </ErrorBoundary>
  );
}
