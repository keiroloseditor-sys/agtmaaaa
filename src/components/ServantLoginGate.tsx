import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUp,
  BarChart3,
  CalendarCheck,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  Copy,
  Download,
  Eye,
  EyeOff,
  HeartHandshake,
  HelpCircle,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Moon,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { sha256Hex } from '../lib/utils';
import { DEFAULT_PASSCODE } from '../services/churchService';
import { Church } from '../types';
import { BrandMark } from './BrandMark';

interface ServantLoginGateProps {
  user: User | null;
  church: Church | null;
  authLoading: boolean;
  authError: string | null;
  unauthorizedDomainHost?: string | null;
  churchLoadError?: string | null;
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

type FeatureKey = 'attendance' | 'visitation' | 'members' | 'analytics';
type DemoStatus = 'present' | 'excused' | 'absent';
type DemoChannel = 'whatsapp' | 'call' | 'visit';
type DemoGroup = 'الكل' | 'جامعيين' | 'خارجيين' | 'ولاد وبنات';

interface FeatureDetail {
  id: FeatureKey;
  tabLabel: string;
  title: string;
  subtitle: string;
  points: string[];
  accentClass: string;
  icon: React.ReactNode;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const LOGIN_ARCH_IMAGE = '/src/assets/images/sanctuary_login_arch_1796346411090.jpg';
const LOGIN_BANNER_IMAGE = '/src/assets/images/church_ministry_banner_1796346411138.jpg';

const FEATURE_LIST: FeatureDetail[] = [
  {
    id: 'attendance',
    tabLabel: 'التحضير السريع',
    title: 'تسجيل الحضور والغياب في ثانية واحدة',
    subtitle: 'جرّب بنفسك تضغط على حالة الحضور تحت عشان تشوف سرعة التحضير جوه الاجتماع.',
    points: [
      'تسجيل حاضر أو معتذر بملاحظة أو غائب بضغطة واحدة',
      'بحث فوري بالكود أو الاسم أو الموبايل من الموبايل واللابتوب',
      'قفل سجل الاجتماع بعد نهايته لحماية البيانات',
    ],
    accentClass: 'text-sky-300 bg-sky-500/20 border-sky-400/30',
    icon: <CalendarCheck className="w-4 h-4" />,
  },
  {
    id: 'visitation',
    tabLabel: 'تنبيهات الافتقاد',
    title: 'محدش من الشباب هيغيب من غير سؤال',
    subtitle: 'البوابة بتلقط الغياب المتكرر تلقائياً وتجهزلك رسالة الواتساب أو المكالمة فوراً.',
    points: [
      'تنبيه تلقائي لما شاب أو بنت يغيبوا عدد مرات متتالية',
      'إرسال رسالة اطمئنان جاهزة على الواتساب أو اتصال مباشر',
      'أرشفة كاملة لكل مكالمة وزيارة مع ملاحظات الخدام',
    ],
    accentClass: 'text-amber-300 bg-amber-500/20 border-amber-400/30',
    icon: <HeartHandshake className="w-4 h-4" />,
  },
  {
    id: 'members',
    tabLabel: 'السنوات الدراسية',
    title: 'تنظيم كامل للجامعيين والخارجيين والولاد والبنات',
    subtitle: 'فلترة فورية حسب المرحلة أو النوع مع كروت QR للطباعة وأعياد الميلاد.',
    points: [
      'تقسيم واضح لجامعيين وخارجيين وولاد وبنات',
      'إصدار كارت عضوية برمز QR جاهز للتحضير السريع',
      'تنبيهات بأعياد الميلاد اللي جاية عشان نعيّد على كل مخدوم',
    ],
    accentClass: 'text-emerald-300 bg-emerald-500/20 border-emerald-400/30',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'analytics',
    tabLabel: 'التقارير والأمان',
    title: 'إحصائيات أسبوعية وشيت Excel بضغطة',
    subtitle: 'تابع نسب الحضور الأسبوعية بالرسوم البيانية ونزّل نسخة احتياطية كاملة.',
    points: [
      'مقارنة الحاضرين والغائبين والمعتذرين أسبوع بأسبوع',
      'تصدير قوائم الأسماء والحضور لملف Excel في أي لحظة',
      'تشفير دخول الخدام برمز أمان وقفل تلقائي للشاشة',
    ],
    accentClass: 'text-violet-300 bg-violet-500/20 border-violet-400/30',
    icon: <BarChart3 className="w-4 h-4" />,
  },
];

const DEMO_ROSTER: Array<{ code: string; name: string; group: Exclude<DemoGroup, 'الكل'> }> = [
  { code: 'YM-101', name: 'كيرلس عماد ميلاد', group: 'جامعيين' },
  { code: 'YM-104', name: 'بولا سامح رياض', group: 'خارجيين' },
  { code: 'YM-108', name: 'دميانة مينا جرجس', group: 'ولاد وبنات' },
];

const DEMO_WEEKS = [
  { label: 'الأسبوع 1', rate: 72, present: 44 },
  { label: 'الأسبوع 2', rate: 79, present: 49 },
  { label: 'الأسبوع 3', rate: 84, present: 52 },
  { label: 'الأسبوع 4', rate: 91, present: 57 },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-new-servant',
    question: 'لو أنا خادم معاهم في الخدمة أدخل إزاي؟',
    answer:
      'سجّل دخول بنفس حساب جوجل المتضاف في صلاحيات الكنيسة من الموبايل أو اللابتوب، وبعد تأكيد الحساب اكتب رمز الدخول عشان تتفتحلك نفس اللوحة والبيانات.',
  },
  {
    id: 'faq-passcode',
    question: 'إيه هو رمز التحقق المبدئي وهل بيتغير؟',
    answer: `الرمز المبدئي لأول مرة هو ${DEFAULT_PASSCODE}، وأمين الخدمة يقدر يغيّره في أي وقت من صفحة الإعدادات أو يفعّل القفل التلقائي للشاشة.`,
  },
  {
    id: 'faq-devices',
    question: 'هل البوابة بتشتغل بنفس الشكل على الموبايل واللابتوب؟',
    answer:
      'أيوه، كل القوائم وأزرار التحضير والإحصائيات والرسوم البيانية متجاوبة ومترتبة عشان تشتغل بسلاسة من الموبايل أو التابلت أو اللابتوب.',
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
  churchLoadError,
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
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [unlockSuccess, setUnlockSuccess] = useState(false);
  const [archImgError, setArchImgError] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  // Interactive showcase & FAQ state
  const [activeFeature, setActiveFeature] = useState<FeatureKey>('attendance');
  const [demoStatus, setDemoStatus] = useState<DemoStatus>('present');
  const [demoBumpTick, setDemoBumpTick] = useState(0);
  const [demoChannel, setDemoChannel] = useState<DemoChannel>('whatsapp');
  const [demoGroup, setDemoGroup] = useState<DemoGroup>('الكل');
  const [selectedWeekIndex, setSelectedWeekIndex] = useState<number>(3);
  const [openFaqId, setOpenFaqId] = useState<string>('faq-new-servant');

  const handleSignOutClick = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!church || verifying || unlockSuccess) return;
    if (!passcode.trim()) {
      setError('لو سمحت اكتب رمز التحقق / باسورد الدخول الأول.');
      setShakeKey((k) => k + 1);
      return;
    }

    setVerifying(true);
    setError('');
    try {
      const hash = await sha256Hex(passcode.trim());
      await new Promise((r) => setTimeout(r, 340));
      if (hash === church.passcodeHash) {
        setUnlockSuccess(true);
        setPasscode('');
        window.setTimeout(() => {
          onUnlock();
        }, 720);
      } else {
        setError('رمز الدخول غلط، اتأكد منه واكتبه تاني.');
        setShakeKey((k) => k + 1);
      }
    } finally {
      setVerifying(false);
    }
  };

  const isHoldingAfterGoogle = Boolean(user && postGoogleHoldSeconds > 0 && !churchLoadError);
  const holdElapsedSeconds = Math.max(0, postGoogleTotalSeconds - postGoogleHoldSeconds);
  const holdPercent =
    postGoogleTotalSeconds > 0
      ? Math.min(100, Math.max(4, Math.round((holdElapsedSeconds / postGoogleTotalSeconds) * 100)))
      : 100;

  const stepOneDone = Boolean(user);
  const stepTwoActive = Boolean(user && church && !isHoldingAfterGoogle);
  const servantName = user?.displayName || church?.leadServantName || 'خادم الاجتماع';
  const servantInitial = servantName.trim().charAt(0);

  const activeStage = !user
    ? authLoading
      ? 'auth-waiting'
      : 'step-google'
    : !church || isHoldingAfterGoogle
    ? 'loading-church'
    : unlockSuccess
    ? 'unlock-success'
    : 'step-passcode';

  const progressPercent = unlockSuccess
    ? 100
    : stepTwoActive
    ? 72
    : isHoldingAfterGoogle
    ? Math.max(32, Math.min(68, Math.round(32 + (holdPercent / 100) * 36)))
    : stepOneDone
    ? 38
    : 18;

  const currentFeature = FEATURE_LIST.find((f) => f.id === activeFeature) || FEATURE_LIST[0];
  const filteredDemoRoster =
    demoGroup === 'الكل' ? DEMO_ROSTER : DEMO_ROSTER.filter((m) => m.group === demoGroup);
  const selectedWeek = DEMO_WEEKS[selectedWeekIndex] || DEMO_WEEKS[3];

  return (
    <div
      dir="rtl"
      className="anim-fade-in relative min-h-screen overflow-x-hidden bg-gradient-to-br from-[#D6E2F5] via-[#E6EEF9] to-[#F3EDE0] dark:from-[#040D1B] dark:via-[#081933] dark:to-[#0C2244] grid grid-cols-1 lg:grid-cols-12 items-stretch"
    >
      {/* Full-Canvas Architectural Backdrop Layer (Eliminates plain white emptiness across Light & Dark modes) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {!bannerImgError && (
          <img
            src={LOGIN_BANNER_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBannerImgError(true)}
            className="anim-hero-pan w-full h-full object-cover opacity-[0.14] dark:opacity-[0.12] mix-blend-multiply dark:mix-blend-screen"
          />
        )}
        <div className="anim-beam-drift absolute -top-32 right-[10%] w-[460px] h-[460px] rounded-full bg-sky-400/20 dark:bg-sky-500/12 blur-3xl" />
        <div
          className="anim-ambient-drift absolute -bottom-36 left-[35%] w-[420px] h-[420px] rounded-full bg-amber-300/25 dark:bg-amber-400/10 blur-3xl"
          style={{ animationDelay: '3s' }}
        />
      </div>

      {/* Right Column: Rich Layered Auth Workspace */}
      <div className="relative z-10 lg:col-span-6 flex flex-col justify-between p-4 sm:p-6 lg:px-10 lg:py-7 gap-5">
        {/* Top Portal Header */}
        <header className="anim-enter-up flex items-center justify-between gap-2.5 sm:gap-4 rounded-2xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-slate-300/60 dark:border-slate-700/60 px-3.5 py-2.5 shadow-xs">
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
        <main id="auth-panel" className="max-w-[520px] w-full mx-auto my-auto py-1 sm:py-3 space-y-4">
          {/* Editorial Hero Lead + Church Snapshot Strip */}
          <div className="anim-enter-up space-y-2" style={{ animationDelay: '50ms' }}>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1B5EA8] dark:text-sky-400">
              {user ? <Lock className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>
                {!user
                  ? 'بوابة دخول الخدام المؤمنة'
                  : !church || isHoldingAfterGoogle
                  ? 'جاري التحقق وتجهيز البيانات'
                  : unlockSuccess
                  ? 'تم التحقق بنجاح'
                  : 'الخطوة التانية: رمز التحقق'}
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span className="text-slate-600 dark:text-slate-400 font-medium">
                {church ? church.churchName : 'كنيسة الملاك روفائيل'}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-[31px] font-bold text-[#081C38] dark:text-white leading-tight">
              {!user
                ? 'أهلاً بيك في سيستم الحضور والغياب'
                : !church || isHoldingAfterGoogle
                ? 'اتأكدنا من دخولك، بنجهز البوابة...'
                : unlockSuccess
                ? `أهلاً بيك يا ${servantName.split(' ')[0]}!`
                : 'اكتب رمز الدخول للوحة التحكم'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {!user
                ? 'سجّل دخول بحساب جوجل بتاعك الأول، وبعدها اكتب رمز التحقق عشان تدخل لوحة الخدام وتسجّل حضور الشباب.'
                : !church || isHoldingAfterGoogle
                ? 'تم تأكيد حساب جوجل بنجاح، بنراجع بيانات الكنيسة وقوايم الحضور والسنوات الدراسية.'
                : unlockSuccess
                ? 'تم تأكيد الرمز بنجاح، بننقلك دلوقتي للوحة الإحصائيات.'
                : 'حسابك اتأكد بنجاح. اكتب رمز التحقق بتاع الخدمة عشان نفتح اللوحة.'}
            </p>
          </div>

          {/* Interactive Journey Micro-Bar (Shows the exact 3 login stages dynamically) */}
          <div
            className="anim-enter-up grid grid-cols-3 gap-2"
            style={{ animationDelay: '85ms' }}
          >
            <div
              className={`rounded-xl px-3 py-2 border backdrop-blur-md transition-all duration-300 ${
                stepOneDone
                  ? 'bg-emerald-950/90 dark:bg-emerald-950/75 border-emerald-500/50 text-emerald-100 shadow-xs'
                  : 'bg-[#081C38] text-white border-[#1B5EA8] shadow-sm'
              }`}
            >
              <div className="text-[10px] opacity-80">المرحلة 1</div>
              <div className="text-[11px] font-bold truncate mt-0.5">دخول بجوجل</div>
            </div>

            <div
              className={`rounded-xl px-3 py-2 border backdrop-blur-md transition-all duration-300 ${
                isHoldingAfterGoogle || (user && !church)
                  ? 'bg-[#081C38] text-white border-sky-400 shadow-sm'
                  : stepTwoActive || unlockSuccess
                  ? 'bg-emerald-950/90 dark:bg-emerald-950/75 border-emerald-500/50 text-emerald-100'
                  : 'bg-white/70 dark:bg-slate-900/70 border-slate-300/70 dark:border-slate-700/70 text-slate-600 dark:text-slate-400'
              }`}
            >
              <div className="text-[10px] opacity-80">المرحلة 2</div>
              <div className="text-[11px] font-bold truncate mt-0.5">تجهيز اللوحة</div>
            </div>

            <div
              className={`rounded-xl px-3 py-2 border backdrop-blur-md transition-all duration-300 ${
                unlockSuccess
                  ? 'bg-emerald-950/90 dark:bg-emerald-950/75 border-emerald-500/50 text-emerald-100'
                  : stepTwoActive
                  ? 'bg-[#081C38] text-white border-amber-400 shadow-sm'
                  : 'bg-white/70 dark:bg-slate-900/70 border-slate-300/70 dark:border-slate-700/70 text-slate-600 dark:text-slate-400'
              }`}
            >
              <div className="text-[10px] opacity-80">المرحلة 3</div>
              <div className="text-[11px] font-bold truncate mt-0.5">رمز الأمان</div>
            </div>
          </div>

          {/* Main Elevated Frosted Glass Auth Card */}
          <div
            className="anim-enter-scale relative bg-white/90 dark:bg-[#0A1930]/92 backdrop-blur-xl border border-slate-300/80 dark:border-slate-700/80 rounded-2xl shadow-xl overflow-hidden"
            style={{ animationDelay: '120ms' }}
          >
            {/* Top Signature Gradient Band */}
            <div className="h-1.5 w-full bg-gradient-to-l from-[#081C38] via-[#1B5EA8] to-amber-500" />

            {/* Organized 2-Step Progress Header */}
            <div className="px-4 sm:px-6 pt-4 pb-3.5 bg-slate-100/85 dark:bg-slate-950/65 border-b border-slate-200/90 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono-tabular shrink-0 transition-all duration-300 ${
                      stepOneDone
                        ? 'bg-emerald-600 text-white scale-105 shadow-xs'
                        : 'bg-[#1B5EA8] text-white shadow-xs'
                    }`}
                  >
                    {stepOneDone ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : '1'}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">الخطوة الأولى</div>
                    <div
                      className={`text-xs font-bold truncate transition-colors ${
                        stepOneDone
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#081C38] dark:text-slate-100'
                      }`}
                    >
                      {stepOneDone ? 'الحساب اتأكد' : 'دخول بالحساب'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono-tabular shrink-0 transition-all duration-300 ${
                      unlockSuccess
                        ? 'bg-emerald-600 text-white scale-105 shadow-xs'
                        : stepTwoActive
                        ? 'bg-[#1B5EA8] text-white shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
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
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {unlockSuccess ? 'تم الدخول' : 'رمز التحقق'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Animated Progress Rail with Light Sheen */}
              <div className="relative w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`relative h-full rounded-full transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
                    unlockSuccess
                      ? 'bg-emerald-600'
                      : 'bg-gradient-to-l from-[#1B5EA8] to-sky-400'
                  }`}
                  style={{ width: `${progressPercent}%` }}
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
                      اختار الإيميل بتاعك من نافذة جوجل اللي اتفتحت واستنى لحظة واحدة عشان نربط حسابك.
                    </p>
                  </div>

                  <div className="space-y-2 max-w-xs mx-auto">
                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="anim-progress-indeterminate w-1/2 h-full rounded-full bg-gradient-to-l from-[#1B5EA8] to-sky-400" />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      مزامنة آمنة مع حساب جوجل
                    </div>
                  </div>
                </div>
              )}

              {/* STAGE B: Step 1 — Google Sign-In */}
              {activeStage === 'step-google' && (
                <div key="step-google" className="anim-enter-up space-y-4">
                  <div className="p-3.5 sm:p-4 rounded-xl bg-gradient-to-br from-[#081C38] to-[#11315E] text-white space-y-2.5 text-xs leading-relaxed shadow-sm">
                    <div className="font-bold text-amber-300 text-xs flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
                        <span>مميزات الدخول بحساب الخادم</span>
                      </span>
                      <span className="text-[10px] text-slate-300 font-normal">
                        {DEFAULT_PASSCODE} مبدئياً
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5 text-slate-200">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>مزامنة فورية لكل قوائم جامعيين وخارجيين وولاد وبنات على السحابة.</span>
                    </div>
                    <div className="flex items-start gap-2.5 text-slate-200">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>تفتح نفس اللوحة من الموبايل أو التابلت أو اللابتوب بنفس التنظيم.</span>
                    </div>
                    <div className="flex items-start gap-2.5 text-slate-200">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>حماية إضافية برمز التحقق عشان بيانات المخدومين تفضل في أمان.</span>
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
                    className="btn-lift group relative overflow-hidden w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl bg-gradient-to-l from-[#081C38] via-[#133B70] to-[#1B5EA8] text-white text-sm font-semibold hover:brightness-110 transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap min-h-[50px] shadow-md"
                  >
                    <span
                      aria-hidden="true"
                      className="anim-shimmer-sweep pointer-events-none absolute inset-0 bg-gradient-to-l from-transparent via-white/15 to-transparent"
                    />
                    <span className="relative z-10 w-6 h-6 rounded-md bg-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                      <GoogleMark />
                    </span>
                    <span className="relative z-10">متابعة بحساب جوجل</span>
                    <ArrowLeft className="relative z-10 w-4 h-4 opacity-90 transition-transform duration-200 group-hover:-translate-x-1" />
                  </button>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>
                      رمز الدخول المبدئي:{' '}
                      <strong className="font-mono-tabular text-[#081C38] dark:text-slate-100">
                        {DEFAULT_PASSCODE}
                      </strong>
                    </span>
                    <span>متوافق مع كل الأجهزة</span>
                  </div>
                </div>
              )}

              {/* STAGE C: Loading Church Data & Variable Post-Google Verification */}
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
                              بنجهز مساحة عمل الخدمة...
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400">
                              {isHoldingAfterGoogle
                                ? 'ثواني وبنتأكد من بيانات الكنيسة وتجهيز الحضور'
                                : 'لحظات وبنحمل بيانات الكنيسة وإعدادات الأمان'}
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
                          <span className="truncate">اتأكدنا من حساب الخادم ({user?.email})</span>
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
                          <span>بنجيب بيانات الكنيسة والسنوات الدراسية...</span>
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
                          <span>بنراجع سجلات الحضور وقوايم الشباب...</span>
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
                          <span>بنجهز خطوة رمز التحقق للأمان</span>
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

              {/* STAGE D: Step 2 — Verification / Passcode Form */}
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
                      <span>متأكد</span>
                    </span>
                  </div>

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
                        autoFocus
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
                          ? 'اكتب الرمز للمتابعة'
                          : `${passcode.length} حروف/أرقام مكتوبة`}
                      </span>
                    </div>
                  </div>

                  {error && (
                    <div className="anim-enter-up p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={verifying}
                    className="btn-lift group relative overflow-hidden w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#1B5EA8] text-white text-sm font-semibold hover:bg-[#164E8D] transition-all disabled:opacity-75 cursor-pointer whitespace-nowrap min-h-[48px] shadow-xs"
                  >
                    {verifying ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>بنتأكد من الرمز...</span>
                      </>
                    ) : (
                      <>
                        <span>دخول لوحة التحكم</span>
                        <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
                      </>
                    )}
                  </button>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      الرمز المبدئي لأول مرة:{' '}
                      <strong className="font-mono-tabular text-slate-800 dark:text-slate-200">
                        {DEFAULT_PASSCODE}
                      </strong>
                    </span>
                    <span>تقدر تغيره من الإعدادات</span>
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
                      الرمز مظبوط! بنفتح لوحة الخدام...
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

        {/* Quiet Footer */}
        <footer
          className="anim-fade-in flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1"
          style={{ animationDelay: '220ms' }}
        >
          <span>كنيسة الملاك روفائيل · بوابة الخدام</span>
          <span>متابعة الحضور والافتقاد</span>
        </footer>
      </div>

      {/* Left Column: World-Class Deep Navy Sanctuary Showcase (Interactive Portal Sandbox + Visual Showcase) */}
      <div className="flex lg:col-span-6 relative overflow-hidden bg-[#071730] flex-col justify-between p-5 sm:p-8 xl:p-11 text-white border-t lg:border-t-0 lg:border-r border-[#173663]">
        {!archImgError ? (
          <img
            src={LOGIN_ARCH_IMAGE}
            alt="كنيسة الملاك روفائيل"
            referrerPolicy="no-referrer"
            onError={() => setArchImgError(true)}
            className="anim-hero-pan absolute inset-0 w-full h-full object-cover opacity-50"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#081C38] via-[#102E57] to-[#06142B]" />
        )}

        {/* Ambient Layered Navy Scrim & Sanctuary Light Glows */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#040E1F] via-[#071730]/85 to-[#071730]/70" />
        <div
          aria-hidden="true"
          className="anim-ambient-drift absolute -top-24 -left-24 w-80 h-80 rounded-full bg-sky-500/20 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="anim-ambient-drift absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-amber-400/15 blur-3xl pointer-events-none"
          style={{ animationDelay: '4s' }}
        />

        {/* Top Showcase Header */}
        <div
          className="anim-enter-up relative z-10 flex items-center justify-between gap-3"
          style={{ animationDelay: '80ms' }}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-amber-300 truncate">
              {church ? church.churchName : 'كنيسة الملاك روفائيل'}
            </div>
            <div className="text-[11px] text-slate-300 truncate">
              {church
                ? `كل يوم ${church.meetingDay} · ${church.meetingName}`
                : 'بوابة متابعة الاجتماع الأسبوعي والافتقاد'}
            </div>
          </div>

          <div className="anim-float-slow shrink-0">
            <BrandMark className="w-10 h-10 sm:w-11 sm:h-11" />
          </div>
        </div>

        {/* Middle Showcase: Editorial Headline + Interactive Live Sandbox + Capabilities Grid */}
        <div className="relative z-10 space-y-5 my-auto py-5 sm:py-7 max-w-2xl w-full mx-auto">
          <div className="anim-enter-up space-y-2" style={{ animationDelay: '130ms' }}>
            <div className="text-[11px] font-semibold text-sky-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>جرّب شكل البوابة التفاعلية من هنا</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl xl:text-[29px] font-bold leading-snug text-white">
              كل متابعة الاجتماع والافتقاد في مكان واحد منظم للخدام
            </h2>
            <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
              منصة متكاملة مصممة لأمين الخدمة والخدام لتسجيل حضور جامعيين وخارجيين وولاد وبنات بسرعة، ومتابعة كل مخدوم بمحبة واهتمام.
            </p>
          </div>

          {/* Interactive 4-Tab Live Sandbox Preview */}
          <div
            className="anim-enter-up rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 p-3.5 sm:p-4 space-y-3.5 shadow-xl"
            style={{ animationDelay: '180ms' }}
          >
            {/* Interactive Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {FEATURE_LIST.map((feat) => {
                const isActive = feat.id === activeFeature;
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => setActiveFeature(feat.id)}
                    className={`btn-lift flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-white text-[#081C38] shadow-sm'
                        : 'bg-white/8 text-slate-200 hover:bg-white/15 border border-white/10'
                    }`}
                  >
                    <span className="shrink-0">{feat.icon}</span>
                    <span className="truncate">{feat.tabLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Animated Interactive Preview Content */}
            <div
              key={currentFeature.id}
              className="anim-view-enter rounded-xl bg-[#051226]/90 border border-white/12 p-3.5 sm:p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${currentFeature.accentClass}`}
                >
                  {currentFeature.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white leading-snug">
                    {currentFeature.title}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 leading-relaxed">
                    {currentFeature.subtitle}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px] sm:text-xs text-slate-200">
                {currentFeature.points.map((point) => (
                  <div key={point} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </div>
                ))}
              </div>

              {/* Interactive Live Controls inside each Feature Tab */}
              <div className="pt-2.5 border-t border-white/10">
                {currentFeature.id === 'attendance' && (
                  <div className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        <span className="font-mono-tabular text-sky-300 ml-1.5">YM-104</span>
                        <span className="font-bold text-white">كيرلس ماجد</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-300 text-[11px]">جامعيين</span>
                      </div>
                      <span
                        key={`${demoStatus}-${demoBumpTick}`}
                        className={`anim-pop-in text-[11px] font-bold ${
                          demoStatus === 'present'
                            ? 'text-emerald-300'
                            : demoStatus === 'excused'
                            ? 'text-amber-300'
                            : 'text-red-300'
                        }`}
                      >
                        {demoStatus === 'present'
                          ? 'تم الحضور'
                          : demoStatus === 'excused'
                          ? 'معتذر بملاحظة'
                          : 'متسجل غائب'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDemoStatus('present');
                          setDemoBumpTick((t) => t + 1);
                        }}
                        className={`btn-lift inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          demoStatus === 'present'
                            ? 'bg-emerald-600 text-white shadow-xs anim-status-present'
                            : 'bg-white/10 text-slate-200 hover:bg-white/15'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>حاضر</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDemoStatus('excused');
                          setDemoBumpTick((t) => t + 1);
                        }}
                        className={`btn-lift inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          demoStatus === 'excused'
                            ? 'bg-amber-600 text-white shadow-xs anim-status-excused'
                            : 'bg-white/10 text-slate-200 hover:bg-white/15'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>معتذر</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDemoStatus('absent');
                          setDemoBumpTick((t) => t + 1);
                        }}
                        className={`btn-lift inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          demoStatus === 'absent'
                            ? 'bg-red-600 text-white shadow-xs anim-status-absent'
                            : 'bg-white/10 text-slate-200 hover:bg-white/15'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>غائب</span>
                      </button>
                    </div>
                  </div>
                )}

                {currentFeature.id === 'visitation' && (
                  <div className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        <div className="font-bold text-white">مريم جرجس · ولاد وبنات</div>
                        <div className="text-amber-300 text-[11px]">
                          غابت مرتين ورا بعض — محتاجة افتقاد
                        </div>
                      </div>
                      <div className="flex items-center gap-1 bg-white/10 p-1 rounded-lg">
                        {(
                          [
                            ['whatsapp', 'واتساب'],
                            ['call', 'مكالمة'],
                            ['visit', 'زيارة'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setDemoChannel(id)}
                            className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              demoChannel === id
                                ? 'bg-white text-[#081C38]'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div
                      key={demoChannel}
                      className="anim-view-enter flex items-center gap-2 text-[11px] text-slate-200 bg-white/5 rounded-lg px-2.5 py-2"
                    >
                      {demoChannel === 'whatsapp' ? (
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : demoChannel === 'call' ? (
                        <Phone className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      ) : (
                        <HeartHandshake className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      )}
                      <span>
                        {demoChannel === 'whatsapp'
                          ? '«سلام ونعمة يا مريم، افتقدناك جداً في اجتماع الشباب ومستنيينك الجمعة الجاية.»'
                          : demoChannel === 'call'
                          ? 'مكالمة اطمئنان مباشرة وتسجيل نتيجة الاتصال في ملف الافتقاد.'
                          : 'ترتيب زيارة أسبوعية مع الخادم المسؤول وتسجيل الملاحظات.'}
                      </span>
                    </div>
                  </div>
                )}

                {currentFeature.id === 'members' && (
                  <div className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-sky-300">
                        <QrCode className="w-3.5 h-3.5 shrink-0" />
                        <span>اختر السنة الدراسية للمعاينة:</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {(['الكل', 'جامعيين', 'خارجيين', 'ولاد وبنات'] as const).map((grp) => (
                          <button
                            key={grp}
                            type="button"
                            onClick={() => setDemoGroup(grp)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              demoGroup === grp
                                ? 'bg-white text-[#081C38]'
                                : 'bg-white/10 text-slate-200 hover:bg-white/15'
                            }`}
                          >
                            {grp}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="divide-y divide-white/10">
                      {filteredDemoRoster.map((item) => (
                        <div
                          key={item.code}
                          className="anim-view-enter py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono-tabular text-sky-300 shrink-0">
                              {item.code}
                            </span>
                            <span className="font-semibold text-white truncate">{item.name}</span>
                          </div>
                          <span className="text-slate-300 shrink-0">{item.group}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {currentFeature.id === 'analytics' && (
                  <div className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-200 font-semibold">
                        {selectedWeek.label}:{' '}
                        <strong className="font-mono-tabular text-emerald-300">
                          {selectedWeek.rate}%
                        </strong>{' '}
                        ({selectedWeek.present} حاضر)
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-300 font-semibold shrink-0">
                        <Download className="w-3.5 h-3.5" />
                        Excel جاهز
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 items-end h-14 pt-1">
                      {DEMO_WEEKS.map((wk, idx) => {
                        const active = idx === selectedWeekIndex;
                        return (
                          <button
                            key={wk.label}
                            type="button"
                            onClick={() => setSelectedWeekIndex(idx)}
                            className="h-full flex flex-col justify-end items-center gap-1 cursor-pointer group"
                          >
                            <div
                              className={`anim-bar-grow w-full rounded-t-md transition-all ${
                                active
                                  ? 'bg-sky-400 shadow-xs'
                                  : 'bg-emerald-400/55 group-hover:bg-emerald-400/80'
                              }`}
                              style={{ height: `${Math.max(24, wk.rate - 25)}%` }}
                            />
                            <span
                              className={`text-[10px] whitespace-nowrap ${
                                active ? 'text-white font-bold' : 'text-slate-400'
                              }`}
                            >
                              {wk.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Capabilities Grid (2x2 across mobile, tablet & desktop) */}
          <div
            className="anim-enter-up grid grid-cols-2 gap-2.5 sm:gap-3"
            style={{ animationDelay: '220ms' }}
          >
            <div className="p-3 sm:p-3.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 space-y-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/15">
              <div className="w-8 h-8 rounded-lg bg-white/12 flex items-center justify-center text-sky-200">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold text-white">متطابق على كل الأجهزة</div>
              <div className="text-[11px] text-slate-300 leading-relaxed">
                نفس كل المميزات والوضوح على الموبايل والتابلت واللابتوب.
              </div>
            </div>

            <div className="p-3 sm:p-3.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 space-y-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/15">
              <div className="w-8 h-8 rounded-lg bg-white/12 flex items-center justify-center text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold text-white">أمان وقفل تلقائي</div>
              <div className="text-[11px] text-slate-300 leading-relaxed">
                باسورد خدام وقفل تلقائي لحماية خصوصية كل المخدومين.
              </div>
            </div>
          </div>

          {/* Mobile Return-to-Login Action (Handy on narrow screens after exploring showcase) */}
          <div className="lg:hidden pt-1">
            <button
              type="button"
              onClick={() => {
                document.getElementById('auth-panel')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="btn-lift w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>اطلع لتسجيل الدخول فوق</span>
            </button>
          </div>
        </div>

        {/* Bottom Verse / Service Spirit Footer */}
        <div
          className="anim-enter-up relative z-10 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-300"
          style={{ animationDelay: '260ms' }}
        >
          <span>"اِفْتَقِدْ سَلاَمَةَ إِخْوَتِكَ" — كل مخدوم ليه مكان واهتمام</span>
          <span className="font-mono-tabular text-sky-200/85 shrink-0">كنيسة الملاك روفائيل</span>
        </div>
      </div>
    </div>
  );
};
