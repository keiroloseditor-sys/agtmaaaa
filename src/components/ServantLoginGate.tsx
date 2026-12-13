import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { sha256Hex } from '../lib/utils';
import {
  getMyAccessRequest,
  submitAccessRequest,
} from '../services/churchService';
import { AccessRequest, Church } from '../types';
import { BrandMark } from './BrandMark';
import { DeveloperSignature } from './DeveloperSignature';

export interface GateAccessDeniedInfo {
  kind: 'unauthorized' | 'invite_rejected' | 'lockdown';
  message: string;
  churchId: string | null;
}

interface ServantLoginGateProps {
  user: User | null;
  church: Church | null;
  authLoading: boolean;
  authError: string | null;
  unauthorizedDomainHost?: string | null;
  authSettingsUrl?: string | null;
  churchLoadError?: string | null;
  accessDenied?: GateAccessDeniedInfo | null;
  hasInviteParam?: boolean;
  initialControlKey?: string;
  postGoogleHoldSeconds?: number;
  postGoogleTotalSeconds?: number;
  onRetryLoadChurch?: () => void;
  onGoogleSignIn: () => Promise<void>;
  onGoogleRedirectSignIn?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUnlock: () => void;
  darkMode?: boolean;
  onToggleDarkMode?: (dark: boolean) => void;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const LOGIN_BANNER_IMAGE = '/src/assets/images/church_ministry_banner_1796346411138.jpg';

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-new-servant',
    question: 'لو أنا خادم معاهم في الخدمة أدخل إزاي؟',
    answer:
      'الدخول متاح فقط للخدام المصرح لهم. لازم أمين الخدمة يضيف إيميل جوجل بتاعك في الإعدادات أو يبعتلك رابط دعوة محمي، وبعدها تكتب مفتاح التحكم (لو متفعل) وباسورد الدخول.',
  },
  {
    id: 'faq-protected-link',
    question: 'ليه مش أي حد معاه حساب جوجل أو الباسورد يقدر يفتح؟',
    answer:
      'البوابة مقفولة تماماً على الخدام المصرح لهم بس، وأمين الخدمة يقدر يفعّل مفتاح تحكم سري وروابط دعوة بمرات استخدام محددة أو يجمّد الدخول فوراً من الإعدادات.',
  },
  {
    id: 'faq-install-app',
    question: 'ينفع أنزّل التطبيق على الآيفون أو الأندرويد؟',
    answer:
      'أيوه! للأندرويد: ادخل صفحة الإعدادات وحمّل ملف الـ APK مباشرة. للآيفون: افتح الموقع في متصفح Safari واضغط زر المشاركة (Share) ثم "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).',
  },
  {
    id: 'faq-devices',
    question: 'هل البوابة بتشتغل بنفس الشكل على الموبايل واللابتوب؟',
    answer:
      'أيوه، كل القوائم وأزرار التحضير والإحصائيات متجاوبة ومترتبة عشان تشتغل بسلاسة من الموبايل أو التابلت أو اللابتوب.',
  },
];

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.2-3.2C17.52 1.68 14.96.6 12 .6 7.46.6 3.56 3.2 1.68 7.04l3.74 2.9C6.32 7.12 8.94 5.04 12 5.04z"
    />
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.78-.07-1.54-.2-2.27H12v4.3h6.45c-.28 1.48-1.12 2.74-2.38 3.58l3.68 2.86c2.15-1.98 3.74-4.9 3.74-8.47z"
    />
    <path
      fill="#FBBC05"
      d="M5.42 14.06A7.14 7.14 0 0 1 5.04 12c0-.72.13-1.42.38-2.06l-3.74-2.9A11.96 11.96 0 0 0 .4 12c0 1.94.46 3.78 1.28 5.4l3.74-2.94z"
    />
    <path
      fill="#34A853"
      d="M12 23.4c3.24 0 5.96-1.07 7.95-2.9l-3.68-2.86c-1.08.72-2.46 1.16-4.27 1.16-3.06 0-5.68-2.08-6.58-4.88l-3.74 2.94C3.56 20.8 7.46 23.4 12 23.4z"
    />
  </svg>
);

export const ServantLoginGate: React.FC<ServantLoginGateProps> = ({
  user,
  church,
  authLoading,
  authError,
  unauthorizedDomainHost,
  authSettingsUrl,
  churchLoadError,
  accessDenied,
  hasInviteParam = false,
  initialControlKey = '',
  postGoogleHoldSeconds = 0,
  postGoogleTotalSeconds = 15,
  onRetryLoadChurch,
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  onSignOut,
  onUnlock,
  darkMode = false,
  onToggleDarkMode,
}) => {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [controlKeyInput, setControlKeyInput] = useState(initialControlKey);
  const [showControlKey, setShowControlKey] = useState(false);
  const [controlKeyVerifiedByLink, setControlKeyVerifiedByLink] = useState(false);

  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [unlockSuccess, setUnlockSuccess] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string>('faq-new-servant');

  // Brute-force cooldown state
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  // Access request state for blocked users opening ?church=
  const [existingRequest, setExistingRequest] = useState<AccessRequest | null>(null);
  const [loadingRequest, setLoadingRequest] = useState(false);
  const [requestNote, setRequestNote] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState('');

  useEffect(() => {
    setControlKeyInput(initialControlKey);
  }, [initialControlKey]);

  // Verify if initialControlKey from URL matches church.controlKeyHash
  useEffect(() => {
    let active = true;
    if (!church?.requireControlKey || !church.controlKeyHash || !initialControlKey.trim()) {
      setControlKeyVerifiedByLink(false);
      return;
    }
    sha256Hex(initialControlKey.trim().toUpperCase())
      .then((hash) => {
        if (active) {
          setControlKeyVerifiedByLink(hash === church.controlKeyHash);
        }
      })
      .catch(() => {
        if (active) setControlKeyVerifiedByLink(false);
      });
    return () => {
      active = false;
    };
  }, [church?.requireControlKey, church?.controlKeyHash, initialControlKey]);

  // Cooldown ticker
  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownLeft(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownLeft(rem);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  // Load existing access request status if unauthorized user opened a church link
  useEffect(() => {
    let active = true;
    if (!user || !accessDenied || accessDenied.kind !== 'unauthorized' || !accessDenied.churchId) {
      setExistingRequest(null);
      return;
    }
    setLoadingRequest(true);
    getMyAccessRequest(accessDenied.churchId, user.uid)
      .then((req) => {
        if (active) setExistingRequest(req);
      })
      .finally(() => {
        if (active) setLoadingRequest(false);
      });
    return () => {
      active = false;
    };
  }, [user, accessDenied]);

  const handleSignOutClick = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handleSubmitAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !accessDenied?.churchId || submittingRequest) return;
    setSubmittingRequest(true);
    setRequestError('');
    try {
      const created = await submitAccessRequest(accessDenied.churchId, user, requestNote);
      setExistingRequest(created);
      setRequestNote('');
    } catch {
      setRequestError('تعذر إرسال الطلب دلوقتي، اتأكد من الاتصال بالإنترنت وجرب تاني.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const recordFailedAttempt = (message: string) => {
    const nextAttempts = failedAttempts + 1;
    setFailedAttempts(nextAttempts);
    if (nextAttempts >= 5) {
      const penaltySeconds = Math.min(300, 60 * Math.pow(2, nextAttempts - 5));
      setCooldownUntil(Date.now() + penaltySeconds * 1000);
      setError(`محاولات غلط كتير. استنى ${penaltySeconds} ثانية قبل ما تجرب تاني.`);
    } else {
      setError(`${message} (${5 - nextAttempts} محاولات باقية)`);
    }
    setShakeKey((k) => k + 1);
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!church || verifying || unlockSuccess) return;
    if (cooldownLeft > 0) {
      setError(`الحساب مقفول مؤقتاً للأمان. استنى ${cooldownLeft} ثانية.`);
      return;
    }

    const needsControlKey = Boolean(church.requireControlKey && church.controlKeyHash);
    const needsPasscode = Boolean(church.requirePasscode);

    if (needsControlKey && !controlKeyVerifiedByLink && !controlKeyInput.trim()) {
      setError('لازم تكتب مفتاح التحكم السري أو تفتح من اللينك المحمي.');
      setShakeKey((k) => k + 1);
      return;
    }

    if (needsPasscode && !passcode.trim()) {
      setError('لو سمحت اكتب رمز التحقق / باسورد الدخول الأول.');
      setShakeKey((k) => k + 1);
      return;
    }

    setVerifying(true);
    setError('');
    try {
      await new Promise((r) => setTimeout(r, 340));

      if (needsControlKey && !controlKeyVerifiedByLink) {
        const keyHash = await sha256Hex(controlKeyInput.trim().toUpperCase());
        if (keyHash !== church.controlKeyHash) {
          recordFailedAttempt('مفتاح التحكم السري غلط، اتأكد منه أو افتح من اللينك المحمي');
          return;
        }
      }

      if (needsPasscode) {
        const hash = await sha256Hex(passcode.trim());
        if (hash !== church.passcodeHash) {
          recordFailedAttempt('رمز الدخول غلط، اتأكد منه واكتبه تاني');
          return;
        }
      }

      setFailedAttempts(0);
      setUnlockSuccess(true);
      setPasscode('');
      window.setTimeout(() => {
        onUnlock();
      }, 650);
    } finally {
      setVerifying(false);
    }
  };

  const isHoldingAfterGoogle = Boolean(
    user && postGoogleHoldSeconds > 0 && !churchLoadError && !accessDenied
  );
  const holdElapsedSeconds = Math.max(0, postGoogleTotalSeconds - postGoogleHoldSeconds);
  const holdPercent =
    postGoogleTotalSeconds > 0
      ? Math.min(100, Math.max(4, Math.round((holdElapsedSeconds / postGoogleTotalSeconds) * 100)))
      : 100;

  const stepOneDone = Boolean(user && !accessDenied);
  const stepTwoActive = Boolean(user && church && !accessDenied && !isHoldingAfterGoogle);
  const servantName = user?.displayName || church?.leadServantName || 'خادم الاجتماع';
  const servantInitial = servantName.trim().charAt(0);

  const activeStage = !user
    ? authLoading
      ? 'auth-waiting'
      : 'step-google'
    : accessDenied
    ? 'access-denied'
    : !church || isHoldingAfterGoogle
    ? 'loading-church'
    : unlockSuccess
    ? 'unlock-success'
    : 'step-passcode';

  const progressPercent = unlockSuccess
    ? 100
    : accessDenied
    ? 50
    : stepTwoActive
    ? 72
    : isHoldingAfterGoogle
    ? Math.max(32, Math.min(68, Math.round(32 + (holdPercent / 100) * 36)))
    : stepOneDone
    ? 38
    : 18;

  const needsControlKey = Boolean(church?.requireControlKey && church?.controlKeyHash);
  const needsPasscode = Boolean(church?.requirePasscode);

  return (
    <div
      dir="rtl"
      className="anim-fade-in relative min-h-screen overflow-x-hidden bg-gradient-to-br from-[#EEF4FC] via-[#F7FAFF] to-[#F8F5EE] dark:from-[#040D1B] dark:via-[#081933] dark:to-[#0C2244] flex flex-col"
    >
      {/* Full-Canvas Subtle Atmospheric Layer */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {!bannerImgError && (
          <img
            src={LOGIN_BANNER_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBannerImgError(true)}
            className="anim-hero-pan w-full h-full object-cover opacity-[0.1] dark:opacity-[0.12] mix-blend-multiply dark:mix-blend-screen"
          />
        )}
        <div className="anim-beam-drift absolute -top-32 right-[12%] w-[520px] h-[520px] rounded-full bg-sky-400/18 dark:bg-sky-500/12 blur-3xl" />
        <div
          className="anim-ambient-drift absolute -bottom-36 left-[15%] w-[460px] h-[460px] rounded-full bg-amber-300/20 dark:bg-amber-400/10 blur-3xl"
          style={{ animationDelay: '3s' }}
        />
      </div>

      {/* Full-Screen Centered Login Workspace */}
      <div className="relative z-10 flex-1 flex flex-col justify-between p-4 sm:p-6 lg:px-10 lg:py-7 gap-5 max-w-5xl w-full mx-auto">
        {/* Top Portal Header */}
        <header className="anim-enter-up flex items-center justify-between gap-2.5 sm:gap-4 rounded-2xl bg-white/85 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/60 px-3.5 sm:px-5 py-2.5 shadow-xs">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
              <span
                aria-hidden="true"
                className="anim-orbit-spin-slow absolute inset-0 rounded-full border border-dashed border-[#1B5EA8]/50 dark:border-sky-400/50"
              />
              <div className="w-9 h-9 rounded-full bg-[#081C38] flex items-center justify-center shadow-xs">
                <BrandMark className="w-8 h-8" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base text-[#081C38] dark:text-slate-100 truncate">
                {church ? church.meetingName : 'اجتماع الشباب والشابات'}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                {church ? church.churchName : 'كنيسة الملاك روفائيل'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onToggleDarkMode && (
              <div className="flex items-center p-1 rounded-xl border border-slate-300/80 dark:border-slate-700 bg-white/90 dark:bg-slate-950/90 shadow-2xs">
                <button
                  type="button"
                  onClick={() => onToggleDarkMode(false)}
                  aria-label="الوضع الفاتح"
                  className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    !darkMode
                      ? 'bg-[#081C38] text-white shadow-xs'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sun className={`w-3.5 h-3.5 ${!darkMode ? 'anim-pop-in' : ''}`} />
                  <span>فاتح</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleDarkMode(true)}
                  aria-label="الوضع الغامق"
                  className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    darkMode
                      ? 'bg-[#1B5EA8] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Moon className={`w-3.5 h-3.5 ${darkMode ? 'anim-pop-in' : ''}`} />
                  <span>غامق</span>
                </button>
              </div>
            )}

            {user && !unlockSuccess && (
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOutClick()}
                className="btn-lift inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
              >
                {signingOut ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                    <span>جاري الخروج...</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-3.5 h-3.5" />
                    <span>تغيير الحساب</span>
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Main Auth Stack */}
        <main id="auth-panel" className="max-w-[560px] w-full mx-auto my-auto py-2 sm:py-4 space-y-4">
          {/* Editorial Hero Lead + Church Snapshot Strip */}
          <div className="anim-enter-up space-y-2" style={{ animationDelay: '50ms' }}>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1B5EA8] dark:text-sky-400">
              {accessDenied ? (
                <ShieldAlert className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
              ) : user ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span className={accessDenied ? 'text-red-600 dark:text-red-400' : ''}>
                {!user
                  ? 'بوابة الخدام المغلقة تحت التحكم'
                  : accessDenied
                  ? 'الوصول مقيد — يحتاج صلاحية'
                  : !church || isHoldingAfterGoogle
                  ? 'جاري التحقق وتجهيز البيانات'
                  : unlockSuccess
                  ? 'تم التحقق بنجاح'
                  : 'الخطوة التانية: التحقق الأمني'}
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span className="text-slate-600 dark:text-slate-400 font-medium">
                {church ? church.churchName : 'كنيسة الملاك روفائيل'}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-[31px] font-bold text-[#081C38] dark:text-white leading-tight">
              {!user
                ? 'أهلاً بيك في سيستم الحضور والغياب'
                : accessDenied
                ? 'الدخول مقفول على غير المصرح لهم'
                : !church || isHoldingAfterGoogle
                ? 'اتأكدنا من حسابك، بنراجع الصلاحية...'
                : unlockSuccess
                ? `أهلاً بيك يا ${servantName.split(' ')[0]}!`
                : 'كمل التحقق الأمني للدخول'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {!user
                ? 'الدخول مقتصر فقط على الخدام المضافين أو أصحاب روابط الدعوة المحمية من أمين الخدمة.'
                : accessDenied
                ? accessDenied.message
                : !church || isHoldingAfterGoogle
                ? 'بنراجع صلاحية حساب جوجل وقائمة الخدام وإعدادات الأمان قبل فتح البوابة.'
                : unlockSuccess
                ? 'تم تأكيد كل خطوات الأمان بنجاح، بننقلك دلوقتي للوحة التحكم.'
                : needsControlKey
                ? 'البوابة دي محمية بمفتاح تحكم سري وباسورد الدخول — مش كفاية حساب جوجل بس.'
                : 'حسابك اتأكد بنجاح. اكتب رمز التحقق بتاع الخدمة عشان نفتح اللوحة.'}
            </p>
          </div>

          {/* Interactive Journey Micro-Bar */}
          <div
            className="anim-enter-up grid grid-cols-3 gap-2"
            style={{ animationDelay: '85ms' }}
          >
            <div
              style={!stepOneDone && !accessDenied ? { backgroundColor: '#081C38', color: '#ffffff' } : undefined}
              className={`rounded-xl px-2.5 sm:px-3 py-2 border backdrop-blur-md transition-all duration-300 ${
                accessDenied
                  ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
                  : stepOneDone
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 shadow-xs'
                  : 'bg-[#081C38] text-white border-[#081C38] shadow-sm'
              }`}
            >
              <div
                className={`text-[10px] ${
                  accessDenied
                    ? 'text-red-600 dark:text-red-400'
                    : stepOneDone
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-300'
                }`}
              >
                المرحلة 1
              </div>
              <div className="text-[11px] font-bold truncate mt-0.5">حساب مصرح به</div>
            </div>

            <div
              style={isHoldingAfterGoogle || (user && !church && !accessDenied) ? { backgroundColor: '#081C38', color: '#ffffff' } : undefined}
              className={`rounded-xl px-2.5 sm:px-3 py-2 border backdrop-blur-md transition-all duration-300 ${
                isHoldingAfterGoogle || (user && !church && !accessDenied)
                  ? 'bg-[#081C38] text-white border-sky-400 shadow-sm'
                  : stepTwoActive || unlockSuccess
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                  : 'bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className={`text-[10px] ${isHoldingAfterGoogle || (user && !church && !accessDenied) ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>المرحلة 2</div>
              <div className="text-[11px] font-bold truncate mt-0.5">فحص التحكم</div>
            </div>

            <div
              style={stepTwoActive && !unlockSuccess ? { backgroundColor: '#081C38', color: '#ffffff' } : undefined}
              className={`rounded-xl px-2.5 sm:px-3 py-2 border backdrop-blur-md transition-all duration-300 ${
                unlockSuccess
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                  : stepTwoActive
                  ? 'bg-[#081C38] text-white border-amber-400 shadow-sm'
                  : 'bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className={`text-[10px] ${stepTwoActive && !unlockSuccess ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>المرحلة 3</div>
              <div className="text-[11px] font-bold truncate mt-0.5">
                {needsControlKey ? 'الرابط + الرمز' : 'رمز الأمان'}
              </div>
            </div>
          </div>

          {/* Main Elevated Frosted Glass Auth Card */}
          <div
            className="anim-enter-scale relative bg-white/95 dark:bg-[#0A1930]/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden"
            style={{ animationDelay: '120ms' }}
          >
            {/* Top Signature Gradient Band */}
            <div
              className={`h-1.5 w-full ${
                accessDenied
                  ? 'bg-gradient-to-l from-red-700 via-red-500 to-amber-500'
                  : 'bg-gradient-to-l from-[#081C38] via-[#1B5EA8] to-amber-500'
              }`}
            />

            {/* Organized 2-Step Progress Header */}
            <div className="px-4 sm:px-6 pt-4 pb-3.5 bg-slate-100/90 dark:bg-slate-950/70 border-b border-slate-200/90 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    style={{
                      backgroundColor: accessDenied
                        ? '#DC2626'
                        : stepOneDone
                        ? '#059669'
                        : '#1B5EA8',
                      color: '#ffffff',
                    }}
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono-tabular shrink-0 transition-all duration-300 ${
                      stepOneDone ? 'scale-105 shadow-xs' : 'shadow-xs'
                    }`}
                  >
                    {accessDenied ? (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    ) : stepOneDone ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    ) : (
                      '1'
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">الخطوة الأولى</div>
                    <div
                      className={`text-xs font-bold truncate transition-colors ${
                        accessDenied
                          ? 'text-red-700 dark:text-red-400'
                          : stepOneDone
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#081C38] dark:text-slate-100'
                      }`}
                    >
                      {accessDenied
                        ? 'محتاج صلاحية'
                        : stepOneDone
                        ? 'الحساب مصرح به'
                        : 'دخول بحساب مصرح'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    style={
                      stepTwoActive || unlockSuccess
                        ? { backgroundColor: unlockSuccess ? '#059669' : '#1B5EA8', color: '#ffffff' }
                        : undefined
                    }
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono-tabular shrink-0 transition-all duration-300 ${
                      unlockSuccess
                        ? 'bg-emerald-600 text-white scale-105 shadow-xs'
                        : stepTwoActive
                        ? 'bg-[#1B5EA8] text-white shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {unlockSuccess ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : '2'}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">الخطوة التانية</div>
                    <div
                      className={`text-xs font-bold truncate transition-colors ${
                        unlockSuccess
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : stepTwoActive
                          ? 'text-[#081C38] dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {unlockSuccess
                        ? 'تم الدخول'
                        : needsControlKey
                        ? 'مفتاح التحكم + الرمز'
                        : 'رمز التحقق'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Animated Progress Rail */}
              <div className="relative w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`relative h-full rounded-full transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
                    accessDenied
                      ? 'bg-red-600'
                      : unlockSuccess
                      ? 'bg-emerald-600'
                      : 'bg-gradient-to-l from-[#1B5EA8] to-sky-400'
                  }`}
                  style={{
                    width: `${progressPercent}%`,
                    backgroundColor: accessDenied
                      ? '#DC2626'
                      : unlockSuccess
                      ? '#059669'
                      : '#1B5EA8',
                  }}
                >
                  <div className="anim-shimmer-sweep absolute inset-0 bg-gradient-to-l from-transparent via-white/45 to-transparent" />
                </div>
              </div>
            </div>

            {/* Stage Body */}
            <div className="p-4 sm:p-6">
              {/* STAGE A: Waiting for Google Sign-In Popup */}
              {activeStage === 'auth-waiting' && (
                <div key="auth-waiting" className="anim-enter-up py-6 sm:py-8 text-center space-y-5">
                  <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                    <div className="anim-orbit-spin absolute inset-0 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#1B5EA8] dark:border-t-sky-400" />
                    <div className="anim-orbit-spin-reverse absolute inset-2 rounded-full border-2 border-dashed border-sky-300/70 dark:border-sky-600/60 border-b-emerald-500" />
                    <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shadow-xs">
                      <GoogleMark />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-display text-base font-bold text-[#081C38] dark:text-slate-100">
                      بنتأكد من حساب جوجل بتاعك...
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
                      اختار الإيميل المصرح به من نافذة جوجل اللي اتفتحت واستنى لحظة واحدة.
                    </p>
                  </div>

                  <div className="space-y-2 max-w-xs mx-auto">
                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="anim-progress-indeterminate w-1/2 h-full rounded-full bg-gradient-to-l from-[#1B5EA8] to-sky-400" />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      فحص الصلاحية على السحابة
                    </div>
                  </div>
                </div>
              )}

              {/* STAGE B: Step 1 — Google Sign-In */}
              {activeStage === 'step-google' && (
                <div key="step-google" className="anim-enter-up space-y-4">
                  {hasInviteParam && (
                    <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
                      <Link2 className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">تم رصد رابط دعوة محمي</div>
                        <div className="text-[11px] opacity-90 mt-0.5">
                          سجّل دخول بحساب جوجل المخصص للدعوة عشان نفحص الصلاحية ونفعّل دخولك.
                        </div>
                      </div>
                    </div>
                  )}

                  {Boolean(initialControlKey) && !hasInviteParam && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                      <KeyRound className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">تم استلام اللينك السري للتحكم</div>
                        <div className="text-[11px] opacity-90 mt-0.5">
                          سجّل بحساب جوجل المصرح به وبعدها كمل الباسورد.
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="p-3.5 sm:p-4 rounded-xl bg-slate-100/90 dark:bg-slate-900 border border-slate-300/80 dark:border-slate-800 space-y-2.5 text-xs leading-relaxed shadow-2xs">
                    <div className="font-bold text-[#081C38] dark:text-sky-300 text-xs flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400 shrink-0" />
                        <span className="font-bold">حماية محكمة تحت التحكم</span>
                      </span>
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                        دخول مقيّد
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5 text-slate-900 dark:text-slate-100 font-semibold">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 stroke-[2.5]" />
                      <span style={{ color: darkMode ? '#F1F5F9' : '#0F2942' }}>
                        مفيش أي حساب جوجل غريب يقدر يفتح اللوحة أو ينشئ مساحة وهمية.
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5 text-slate-900 dark:text-slate-100 font-semibold">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 stroke-[2.5]" />
                      <span style={{ color: darkMode ? '#F1F5F9' : '#0F2942' }}>
                        روابط دعوة مؤقتة بمرات استخدام محددة وقفل على إيميل معين.
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5 text-slate-900 dark:text-slate-100 font-semibold">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 stroke-[2.5]" />
                      <span style={{ color: darkMode ? '#F1F5F9' : '#0F2942' }}>
                        تحقق إضافي بمفتاح التحكم السري + باسورد الدخول وقفل فوري لكل الأجهزة.
                      </span>
                    </div>
                  </div>

                  {authError && (
                    <div className="anim-shake p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 space-y-2.5 leading-relaxed">
                      <div>{authError}</div>
                      {unauthorizedDomainHost && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard
                                ?.writeText(unauthorizedDomainHost)
                                .then(() => {
                                  setCopiedDomain(true);
                                  window.setTimeout(() => setCopiedDomain(false), 2000);
                                })
                                .catch(() => {});
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                          >
                            {copiedDomain ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>اتنسخ الدومين</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span dir="ltr">انسخ: {unauthorizedDomainHost}</span>
                              </>
                            )}
                          </button>
                          {authSettingsUrl && (
                            <a
                              href={authSettingsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 text-red-700 dark:text-red-300 text-[11px] font-semibold hover:bg-red-100/70 dark:hover:bg-red-950"
                            >
                              <span>افتح إعدادات الدومين في Firebase</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      )}
                      {onGoogleRedirectSignIn && (
                        <div className="pt-1">
                          <button
                            type="button"
                            disabled={authLoading}
                            onClick={() => void onGoogleRedirectSignIn()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 text-red-700 dark:text-red-300 text-[11px] font-semibold hover:bg-red-100/70 dark:hover:bg-red-950 cursor-pointer"
                          >
                            <span>الدخول بالتحويل المباشر (بدون نافذة منبثقة)</span>
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void onGoogleSignIn()}
                    style={{ backgroundColor: '#081C38', color: '#ffffff' }}
                    className="btn-lift group relative overflow-hidden w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl bg-[#081C38] hover:bg-[#112F5A] dark:bg-[#1B5EA8] dark:hover:bg-[#164E8D] text-white text-sm font-bold transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap min-h-[50px] shadow-sm"
                  >
                    <span className="relative z-10 w-6 h-6 rounded-md bg-white flex items-center justify-center shrink-0 shadow-2xs">
                      <GoogleMark />
                    </span>
                    <span className="relative z-10 text-white font-bold text-sm" style={{ color: '#ffffff' }}>
                      متابعة بحساب جوجل المصرح به
                    </span>
                    <ArrowLeft className="relative z-10 w-4 h-4 text-white opacity-90 transition-transform duration-200 group-hover:-translate-x-1" />
                  </button>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>الدخول تحت إشراف أمين الخدمة</span>
                    <span>حماية متعددة الطبقات</span>
                  </div>
                </div>
              )}

              {/* STAGE C-BLOCKED: Access Denied / Invite Rejected / Lockdown */}
              {activeStage === 'access-denied' && accessDenied && (
                <div key="access-denied" className="anim-enter-up space-y-4">
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-red-50/90 dark:bg-red-950/35 border border-red-200 dark:border-red-900">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                        <ShieldAlert className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-red-900 dark:text-red-200 truncate">
                          {user?.displayName || 'حساب غير مصرح'}
                        </div>
                        <div className="text-[11px] text-red-700 dark:text-red-300 truncate font-mono-tabular">
                          {user?.email}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-red-700 dark:text-red-300 shrink-0">
                      مرفوض
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      {accessDenied.kind === 'lockdown'
                        ? 'البوابة مقفولة مؤقتاً من أمين الخدمة'
                        : accessDenied.kind === 'invite_rejected'
                        ? 'تعذر استخدام رابط الدعوة'
                        : 'الحساب ده مش متضاف في قايمة الخدام'}
                    </div>
                    <p>{accessDenied.message}</p>
                    {!accessDenied.churchId && accessDenied.kind === 'unauthorized' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        لو أنت خادم في الخدمة، اطلب من أمين الخدمة يبعتلك <strong>لينك الدعوة المحمي</strong> أو يضيف إيميلك من الإعدادات.
                      </p>
                    )}
                  </div>

                  {/* Allow requesting approval when user arrived with a valid ?church= link */}
                  {accessDenied.kind === 'unauthorized' && accessDenied.churchId && (
                    <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                      {loadingRequest ? (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>بنراجع حالة طلب الدخول...</span>
                        </div>
                      ) : existingRequest ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <Clock className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400" />
                              <span>حالة طلب الموافقة بتاعك:</span>
                            </span>
                            <span
                              className={`font-bold ${
                                existingRequest.status === 'approved'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : existingRequest.status === 'rejected'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {existingRequest.status === 'approved'
                                ? 'تمت الموافقة ✓'
                                : existingRequest.status === 'rejected'
                                ? 'مرفوض من الإدارة'
                                : 'قيد المراجعة عند أمين الخدمة'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {existingRequest.status === 'approved'
                              ? 'أمين الخدمة وافق على دخولك، اضغط "فحص الصلاحية تاني" عشان تدخل.'
                              : existingRequest.status === 'rejected'
                              ? 'تم رفض طلب الدخول ده من أمين الخدمة.'
                              : 'الطلب وصل لأمين الخدمة. أول ما يوافق اضغط "فحص الصلاحية تاني".'}
                          </p>
                        </div>
                      ) : (
                        <form onSubmit={(e) => void handleSubmitAccessRequest(e)} className="space-y-2.5">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            اطلب إذن دخول من أمين الخدمة
                          </div>
                          <input
                            type="text"
                            maxLength={250}
                            value={requestNote}
                            onChange={(e) => setRequestNote(e.target.value)}
                            placeholder="اكتب اسمك أو خدمتك عشان أمين الخدمة يعرفك (اختياري)..."
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                          />
                          {requestError && (
                            <div className="text-[11px] text-red-600 dark:text-red-400">
                              {requestError}
                            </div>
                          )}
                          <button
                            type="submit"
                            disabled={submittingRequest}
                            className="btn-lift w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] disabled:opacity-60 cursor-pointer"
                          >
                            {submittingRequest ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>{submittingRequest ? 'بنبعت الطلب...' : 'ابعت طلب موافقة لأمين الخدمة'}</span>
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {onRetryLoadChurch && (
                      <button
                        type="button"
                        onClick={onRetryLoadChurch}
                        className="btn-lift inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#081C38] dark:bg-[#1B5EA8] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>فحص الصلاحية تاني</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={signingOut}
                      onClick={() => void handleSignOutClick()}
                      className="btn-lift inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>الدخول بحساب تاني</span>
                    </button>
                  </div>
                </div>
              )}

              {/* STAGE C: Loading Church Data */}
              {activeStage === 'loading-church' && (
                <div key="loading-church" className="anim-enter-up py-4 sm:py-5 space-y-4">
                  {churchLoadError ? (
                    <div className="space-y-4">
                      <div className="anim-shake p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                        {churchLoadError}
                      </div>
                      {onRetryLoadChurch && (
                        <button
                          type="button"
                          onClick={onRetryLoadChurch}
                          className="btn-lift w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#1B5EA8] text-white text-sm font-semibold hover:bg-[#164E8D] cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
                          <span>حاول تاني</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                            <div className="anim-orbit-spin absolute inset-0 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#1B5EA8] dark:border-t-sky-400" />
                            <div className="anim-orbit-spin-reverse absolute inset-1.5 rounded-full border border-dashed border-sky-300 dark:border-sky-700 border-b-emerald-500" />
                            <Cloud className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#081C38] dark:text-slate-100">
                              بنفحص الصلاحية وبنجهز البوابة...
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400">
                              {isHoldingAfterGoogle
                                ? 'ثواني وبنتأكد من بيانات الكنيسة وقوايم الأمان'
                                : 'لحظات وبنحمل بيانات الكنيسة وإعدادات التحكم'}
                            </div>
                          </div>
                        </div>

                        {isHoldingAfterGoogle && (
                          <div className="shrink-0 text-left">
                            <div className="text-xs font-bold font-mono-tabular text-[#1B5EA8] dark:text-sky-400">
                              {holdPercent}%
                            </div>
                            <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                              {postGoogleHoldSeconds} ث
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="anim-enter-up flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-900/60">
                          <Check className="w-4 h-4 shrink-0" />
                          <span className="truncate">اتأكدنا من حساب جوجل ({user?.email})</span>
                        </div>

                        <div
                          className={`anim-enter-up flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                            church && (!isHoldingAfterGoogle || holdPercent >= 30)
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-900/60'
                              : 'bg-slate-50 dark:bg-slate-950 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                          style={{ animationDelay: '120ms' }}
                        >
                          {church && (!isHoldingAfterGoogle || holdPercent >= 30) ? (
                            <Check className="w-4 h-4 shrink-0" />
                          ) : (
                            <Loader2 className="w-4 h-4 animate-spin text-[#1B5EA8] shrink-0" />
                          )}
                          <span>بنطابق الحساب مع قايمة الخدام المصرح لهم...</span>
                        </div>

                        <div
                          className={`anim-enter-up flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                            isHoldingAfterGoogle && holdPercent >= 62
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-900/60'
                              : isHoldingAfterGoogle && holdPercent >= 30
                              ? 'bg-slate-50 dark:bg-slate-950 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                              : 'bg-slate-50/60 dark:bg-slate-950/50 border-slate-200/60 dark:border-slate-800/70 text-slate-500 dark:text-slate-400'
                          }`}
                          style={{ animationDelay: '220ms' }}
                        >
                          {isHoldingAfterGoogle && holdPercent >= 62 ? (
                            <Check className="w-4 h-4 shrink-0" />
                          ) : isHoldingAfterGoogle && holdPercent >= 30 ? (
                            <Loader2 className="w-4 h-4 animate-spin text-[#1B5EA8] shrink-0" />
                          ) : (
                            <Users className="w-4 h-4 shrink-0" />
                          )}
                          <span>بنفحص حالة القفل ومفتاح التحكم السري...</span>
                        </div>

                        <div
                          className={`anim-enter-up flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                            isHoldingAfterGoogle && holdPercent >= 88
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-900/60'
                              : isHoldingAfterGoogle && holdPercent >= 62
                              ? 'bg-slate-50 dark:bg-slate-950 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                              : 'bg-slate-50/60 dark:bg-slate-950/50 border-slate-200/60 dark:border-slate-800/70 text-slate-500 dark:text-slate-400'
                          }`}
                          style={{ animationDelay: '300ms' }}
                        >
                          {isHoldingAfterGoogle && holdPercent >= 88 ? (
                            <Check className="w-4 h-4 shrink-0" />
                          ) : isHoldingAfterGoogle && holdPercent >= 62 ? (
                            <Loader2 className="w-4 h-4 animate-spin text-[#1B5EA8] shrink-0" />
                          ) : (
                            <Lock className="w-4 h-4 shrink-0" />
                          )}
                          <span>بنجهز خطوة التحقق الأمني</span>
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        {isHoldingAfterGoogle ? (
                          <div
                            className="h-full rounded-full bg-gradient-to-l from-[#1B5EA8] to-sky-400 transition-all duration-1000 ease-linear"
                            style={{ width: `${holdPercent}%` }}
                          />
                        ) : (
                          <div className="anim-progress-indeterminate w-1/2 h-full rounded-full bg-gradient-to-l from-[#1B5EA8] to-sky-400" />
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* STAGE D: Step 2 — Control Key + Passcode Form */}
              {activeStage === 'step-passcode' && church && (
                <form
                  key={`step-passcode-${shakeKey}`}
                  onSubmit={(e) => void handlePasscodeSubmit(e)}
                  className={`${shakeKey > 0 ? 'anim-shake' : 'anim-enter-up'} space-y-4`}
                >
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      {user?.photoURL && !avatarError ? (
                        <img
                          src={user.photoURL}
                          alt={servantName}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarError(true)}
                          className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[#1B5EA8] text-white flex items-center justify-center text-sm font-bold shrink-0">
                          {servantInitial}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {servantName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono-tabular">
                          {user?.email}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>حساب مصرح</span>
                    </span>
                  </div>

                  {/* Secret Control Key / Protected Link Check */}
                  {needsControlKey && (
                    <div>
                      {controlKeyVerifiedByLink ? (
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                          <span className="flex items-center gap-2 font-semibold">
                            <Link2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>تم التحقق من اللينك السري للتحكم ✓</span>
                          </span>
                          <span className="text-[11px] font-mono-tabular opacity-80">محمي</span>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="control-key-input"
                              className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-[#1B5EA8] dark:text-sky-400" />
                              <span>مفتاح التحكم السري *</span>
                            </label>
                            <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                              أو افتح من اللينك السري
                            </span>
                          </div>
                          <div className="relative">
                            <Link2 className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="control-key-input"
                              type={showControlKey ? 'text' : 'password'}
                              dir="ltr"
                              value={controlKeyInput}
                              onChange={(e) => {
                                setControlKeyInput(e.target.value);
                                if (error) setError('');
                              }}
                              placeholder="MLK-XXXX-XXXX-XXXX"
                              className="w-full pr-10 pl-11 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-center text-sm tracking-wider focus:outline-none focus:ring-2 focus:ring-[#1B5EA8] font-mono-tabular uppercase"
                            />
                            <button
                              type="button"
                              onClick={() => setShowControlKey((prev) => !prev)}
                              aria-label={showControlKey ? 'اخفي المفتاح' : 'وريني المفتاح'}
                              className="btn-lift absolute left-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {showControlKey ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Passcode Input */}
                  {needsPasscode && (
                    <div>
                      <div className="flex items-center justify-between mb-2 gap-2">
                        <label
                          htmlFor="servant-passcode"
                          className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          رمز التحقق / باسورد الدخول
                        </label>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {church.meetingName}
                        </span>
                      </div>

                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="servant-passcode"
                          type={showPasscode ? 'text' : 'password'}
                          dir="ltr"
                          value={passcode}
                          onChange={(e) => {
                            setPasscode(e.target.value);
                            if (error) setError('');
                          }}
                          autoFocus={!needsControlKey || controlKeyVerifiedByLink}
                          autoComplete="current-password"
                          placeholder="••••"
                          className="w-full pr-10 pl-11 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-center text-base tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-[#1B5EA8] focus:border-[#1B5EA8] font-mono-tabular transition-shadow"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPasscode((prev) => !prev)}
                          aria-label={showPasscode ? 'اخفي الرمز' : 'وريني الرمز'}
                          className="btn-lift absolute left-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        >
                          <span key={showPasscode ? 'eye-off' : 'eye'} className="anim-pop-in inline-flex">
                            {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </span>
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                          {[0, 1, 2, 3].map((slot) => {
                            const filled = passcode.length > slot;
                            return (
                              <span
                                key={`${slot}-${filled}`}
                                className={`h-2 rounded-full transition-all duration-200 ${
                                  filled
                                    ? 'anim-pop-in w-5 bg-[#1B5EA8] dark:bg-sky-400'
                                    : 'w-2 bg-slate-200 dark:bg-slate-700'
                                }`}
                              />
                            );
                          })}
                          {passcode.length > 4 && (
                            <span className="anim-pop-in font-mono-tabular font-semibold text-[#1B5EA8] dark:text-sky-400">
                              +{passcode.length - 4}
                            </span>
                          )}
                        </div>
                        <span>
                          {passcode.length === 0
                            ? 'اكتب الرمز السري للمتابعة'
                            : `${passcode.length} حروف/أرقام مكتوبة`}
                        </span>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="anim-enter-up p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={verifying || cooldownLeft > 0}
                    className="btn-lift group relative overflow-hidden w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#1B5EA8] text-white text-sm font-semibold hover:bg-[#164E8D] transition-all disabled:opacity-65 cursor-pointer whitespace-nowrap min-h-[48px] shadow-xs"
                  >
                    {cooldownLeft > 0 ? (
                      <>
                        <Clock className="w-4 h-4" />
                        <span className="font-mono-tabular">استنى {cooldownLeft} ثانية للأمان</span>
                      </>
                    ) : verifying ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>بنتأكد من الأمان...</span>
                      </>
                    ) : (
                      <>
                        <span>دخول لوحة التحكم</span>
                        <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
                      </>
                    )}
                  </button>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>لو نسيت الرمز أو المفتاح، اسأل أمين الخدمة</span>
                    <span>حماية مزدوجة</span>
                  </div>
                </form>
              )}

              {/* STAGE E: Unlock Success Transition */}
              {activeStage === 'unlock-success' && (
                <div key="unlock-success" className="anim-enter-scale py-7 text-center space-y-4">
                  <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                    <div className="anim-pop-in absolute inset-0 rounded-full bg-emerald-100/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800" />
                    <div
                      className="anim-pop-in relative w-14 h-14 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md"
                      style={{ animationDelay: '70ms' }}
                    >
                      <Check className="w-7 h-7 stroke-[2.5]" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-display text-base font-bold text-[#081C38] dark:text-slate-100">
                      التحقق مظبوط! بنفتح لوحة الخدام...
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {church?.meetingName} · {church?.churchName}
                    </p>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden max-w-xs mx-auto">
                    <div className="anim-progress-fill w-full h-full bg-emerald-600 rounded-full" />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Servant Guide & FAQ Accordion */}
          <div
            className="anim-enter-up rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-md border border-slate-300/70 dark:border-slate-700/70 p-3.5 sm:p-4 space-y-2 shadow-sm"
            style={{ animationDelay: '170ms' }}
          >
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2 text-xs font-bold text-[#081C38] dark:text-slate-100">
                <HelpCircle className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400 shrink-0" />
                <span>دليل الخادم السريع</span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                اضغط على أي سؤال
              </span>
            </div>

            <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id} className="py-2 first:pt-1 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                      className="w-full flex items-center justify-between gap-2 text-right text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-[#1B5EA8] dark:hover:text-sky-400 transition-colors cursor-pointer py-1"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#1B5EA8] dark:text-sky-400' : ''
                        }`}
                      />
                    </button>
                    <div
                      className={`grid transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isOpen
                          ? 'grid-rows-[1fr] opacity-100 pt-1.5'
                          : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.answer}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </main>

        {/* Quiet Footer + Developer Credit */}
        <footer
          className="anim-fade-in space-y-2.5 pt-1"
          style={{ animationDelay: '220ms' }}
        >
          <DeveloperSignature />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 px-1">
            <span>كنيسة الملاك روفائيل · بوابة الخدام</span>
            <span>متابعة الحضور والافتقاد</span>
          </div>
        </footer>
      </div>
    </div>
  );
};
