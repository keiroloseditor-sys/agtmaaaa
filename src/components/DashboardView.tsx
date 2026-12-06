import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowUpLeft,
  Cake,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  Database,
  HeartHandshake,
  Layers,
  MessageCircle,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  buildWhatsappLink,
  computeMemberStats,
  computeSessionAnalytics,
  formatArabicDate,
  formatWhatsappMessage,
  getDaysUntilBirthday,
} from '../lib/utils';
import {
  AppView,
  AttendanceRecord,
  Church,
  MeetingSession,
  VisitationLog,
  YouthMember,
} from '../types';

interface DashboardViewProps {
  church: Church;
  user: User;
  members: YouthMember[];
  sessions: MeetingSession[];
  attendance: AttendanceRecord[];
  visitations: VisitationLog[];
  onNavigate: (view: AppView) => void;
  onQuickVisitation: (member: YouthMember) => void;
  onSeedSampleData: () => Promise<void>;
  seeding: boolean;
}

const MINISTRY_BANNER_IMAGE = '/src/assets/images/church_ministry_banner_1796346411138.jpg';

export const DashboardView: React.FC<DashboardViewProps> = ({
  church,
  user,
  members,
  sessions,
  attendance,
  visitations,
  onNavigate,
  onQuickVisitation,
  onSeedSampleData,
  seeding,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<'birthdays' | 'top'>('birthdays');
  const [bannerError, setBannerError] = useState(false);

  const activeMembers = useMemo(() => members.filter((m) => m.active), [members]);
  const maleCount = useMemo(
    () => activeMembers.filter((m) => m.gender === 'male').length,
    [activeMembers]
  );
  const femaleCount = useMemo(
    () => activeMembers.filter((m) => m.gender === 'female').length,
    [activeMembers]
  );

  const memberStats = useMemo(
    () => computeMemberStats(members, sessions, attendance, church.absenceAlertThreshold),
    [members, sessions, attendance, church.absenceAlertThreshold]
  );

  const sessionAnalytics = useMemo(
    () => computeSessionAnalytics(sessions, members, attendance),
    [sessions, members, attendance]
  );

  const recentSessions = useMemo(
    () => sessionAnalytics.slice(-8),
    [sessionAnalytics]
  );

  const latestSession = sessionAnalytics[sessionAnalytics.length - 1] || null;

  const averageRate = useMemo(() => {
    const withData = sessionAnalytics.filter((s) => s.present + s.absent + s.excused > 0);
    if (withData.length === 0) return 0;
    const sum = withData.reduce((acc, item) => acc + item.rate, 0);
    return Math.round(sum / withData.length);
  }, [sessionAnalytics]);

  const urgentFollowUps = useMemo(
    () =>
      memberStats
        .filter((s) => s.needsFollowUp)
        .sort((a, b) => b.consecutiveAbsences - a.consecutiveAbsences),
    [memberStats]
  );

  const upcomingBirthdays = useMemo(() => {
    return activeMembers
      .map((m) => ({
        member: m,
        daysUntil: getDaysUntilBirthday(m.birthDate),
      }))
      .filter((x): x is { member: YouthMember; daysUntil: number } => x.daysUntil !== null && x.daysUntil <= 30)
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [activeMembers]);

  const topConsistent = useMemo(() => {
    return memberStats
      .filter((s) => s.member.active && s.totalSessionsTracked > 0)
      .sort((a, b) => b.attendanceRate - a.attendanceRate || b.presentCount - a.presentCount)
      .slice(0, 6);
  }, [memberStats]);

  const groupDistribution = useMemo(() => {
    const map = new Map<string, { total: number; male: number; female: number }>();
    for (const g of church.groups) {
      map.set(g, { total: 0, male: 0, female: 0 });
    }
    for (const m of activeMembers) {
      const current = map.get(m.group) || { total: 0, male: 0, female: 0 };
      current.total += 1;
      if (m.gender === 'male') current.male += 1;
      else current.female += 1;
      map.set(m.group, current);
    }
    return Array.from(map.entries()).map(([name, counts]) => ({ name, ...counts }));
  }, [activeMembers, church.groups]);

  const servantDisplayName = user.displayName || church.leadServantName;
  const servantInitial = servantDisplayName.trim().charAt(0);

  const maxBarValue = Math.max(
    1,
    ...recentSessions.map((s) => s.present + s.absent + s.excused)
  );

  return (
    <div className="space-y-4 sm:space-y-5 lg:space-y-6">
      {/* Executive Photo-Blended Navy Hero Profile Banner (matching reference screenshot) */}
      <div className="relative rounded-2xl overflow-hidden shadow-sm border border-[#122B4D] bg-[#071934]">
        {!bannerError && (
          <img
            src={MINISTRY_BANNER_IMAGE}
            alt="مبنى الكنيسة"
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="absolute inset-0 w-full h-full object-cover object-left"
          />
        )}
        {/* Smooth directional navy fade: strong legibility on narrow screens, revealing photo on desktop */}
        <div className="absolute inset-0 bg-gradient-to-l from-[#071934] via-[#071934]/95 to-[#071934]/80 lg:to-[#071934]/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06142B]/90 via-transparent to-transparent" />

        <div className="relative z-10 p-4 sm:p-6 lg:p-7 text-white">
          {/* Top Row: Avatar + Greeting + Name + Status Checks + Action Buttons */}
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 sm:gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
              {/* Circular Avatar Ring */}
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full ring-2 ring-white/40 bg-[#0F2942] overflow-hidden flex items-center justify-center shrink-0 shadow-md">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={servantDisplayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display text-xl sm:text-2xl font-bold text-white">
                    {servantInitial}
                  </span>
                )}
              </div>

              <div className="space-y-1.5 sm:space-y-2 min-w-0">
                <div className="text-xs font-medium text-slate-300">أهلاً بيك</div>
                <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold text-white leading-tight">
                  {servantDisplayName}
                </h2>
                <div className="text-xs sm:text-sm text-slate-200/90 flex flex-wrap items-center gap-2">
                  <span>{church.meetingName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{church.churchName}</span>
                </div>

                {/* Crisp Mint Check Indicators matching reference screenshot */}
                <div className="pt-1 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[11px] sm:text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-300">حالة الخدمة</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DCFCE7] text-[#166534] font-semibold">
                      <Check className="w-3 h-3 stroke-[2.5]" />
                      <span>شغالة</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-300">الحساب</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DCFCE7] text-[#166534] font-semibold">
                      <Check className="w-3 h-3 stroke-[2.5]" />
                      <span>مفعّل</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-300">الباسورد</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DCFCE7] text-[#166534] font-semibold">
                      <Check className="w-3 h-3 stroke-[2.5]" />
                      <span>{church.requirePasscode ? 'مقفول' : 'مفتوح'}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Primary Actions */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="btn-lift group inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-white text-[#081C38] text-xs font-bold hover:bg-slate-100 cursor-pointer whitespace-nowrap shadow-xs min-h-[42px]"
              >
                <CalendarCheck className="w-4 h-4 text-[#1B5EA8] shrink-0 transition-transform group-hover:scale-110" />
                <span>سجّل الحضور</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('members')}
                className="btn-lift group inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-white/12 border border-white/25 text-white text-xs font-semibold hover:bg-white/20 cursor-pointer whitespace-nowrap backdrop-blur-xs min-h-[42px]"
              >
                <UserPlus className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110" />
                <span>ضيف شاب / بنت</span>
              </button>
            </div>
          </div>

          {/* Unified Bottom Info Grid with Translucent Icon Boxes */}
          <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-200 shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-300 truncate">الأسَر والمراحل</div>
                <div className="text-xs sm:text-sm font-bold text-white tabular-nums truncate">
                  {church.groups.length} أسَر متسجلة
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-200 shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-300 truncate">إجمالي الشباب والبنات</div>
                <div className="text-xs sm:text-sm font-bold text-white tabular-nums truncate">
                  {activeMembers.length} شاب وبنت
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-200 shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-300 truncate">ميعاد الاجتماع</div>
                <div className="text-xs sm:text-sm font-bold text-white truncate">
                  كل يوم {church.meetingDay}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-200 shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-300 truncate">أمين الخدمة</div>
                <div className="text-xs sm:text-sm font-bold text-white truncate">
                  {church.leadServantName}
                </div>
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-200 shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-300 truncate">تنبيه الافتقاد التلقائي</div>
                <div className="text-xs sm:text-sm font-bold text-white tabular-nums truncate">
                  لو غاب {church.absenceAlertThreshold} مرات ورا بعض
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column KPI Strip with Top Colored Accent Borders (2x2 on mobile/tablet, 4x1 on desktop) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('members')}
          style={{ animationDelay: '0ms' }}
          className="anim-enter-up btn-lift group text-right bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#0284C7] rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
              الشباب والبنات
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center text-[#0284C7] dark:text-sky-400 shrink-0 transition-transform group-hover:scale-110">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums text-center my-1">
            {activeMembers.length}
          </div>
          <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 text-center tabular-nums truncate">
            {maleCount} شباب · {femaleCount} بنات
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          style={{ animationDelay: '55ms' }}
          className="anim-enter-up btn-lift group text-right bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#0D9488] rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
              حضور آخر اجتماع
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center text-[#0D9488] dark:text-teal-400 shrink-0 transition-transform group-hover:scale-110">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums text-center my-1">
            {latestSession ? `${latestSession.rate}%` : '—'}
          </div>
          <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 text-center tabular-nums truncate">
            {latestSession
              ? `${latestSession.present} جم · ${formatArabicDate(latestSession.session.date)}`
              : 'لسه مسجلناش'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          style={{ animationDelay: '110ms' }}
          className="anim-enter-up btn-lift group text-right bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#D97706] rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
              متوسط الحضور
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center text-[#D97706] dark:text-amber-400 shrink-0 transition-transform group-hover:scale-110">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums text-center my-1">
            {averageRate}%
          </div>
          <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 text-center tabular-nums truncate">
            في {sessions.length} اجتماع
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('visitations')}
          style={{ animationDelay: '165ms' }}
          className="anim-enter-up btn-lift group text-right bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#7C3AED] rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
              محتاجين افتقاد
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-violet-50 dark:bg-violet-950/60 flex items-center justify-center text-[#7C3AED] dark:text-violet-400 shrink-0 transition-transform group-hover:scale-110">
              <HeartHandshake className="w-4 h-4" />
            </div>
          </div>
          <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums text-center my-1">
            {urgentFollowUps.length}
          </div>
          <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 text-center tabular-nums truncate">
            {visitations.length} افتقاد اتسجل
          </div>
        </button>
      </div>

      {/* Empty Data Prompt Banner (if brand-new database) */}
      {members.length === 0 && sessions.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-8 text-center shadow-xs">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
            يلا نبدأ نضيف شباب وبنات الاجتماع
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto mb-5 leading-relaxed">
            لوحة الخدام جاهزة ومتوصلة بالسحابة. تقدر تبدأ تضيف أسماء الشباب والبنات بنفسك، أو تنزّل بيانات تجريبية جاهزة عشان تشوف الإحصائيات والرسوم البيانية على طول.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1B5EA8] text-white text-sm font-medium hover:bg-[#164E8D] transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>ضيف شاب أو بنت</span>
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onSeedSampleData()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              <span>{seeding ? 'بننزل البيانات...' : 'نزّل بيانات تجريبية للتجربة'}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
            {/* Attendance Trend Chart */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    الحضور والغياب في آخر الاجتماعات
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    مقارنة اللي جم واللي غابوا واللي اعتذروا في آخر {recentSessions.length} اجتماعات
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                    حاضر
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                    معتذر
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-red-500 inline-block" />
                    غائب
                  </span>
                </div>
              </div>

              {recentSessions.length === 0 ? (
                <div className="h-60 flex flex-col items-center justify-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  <span>لسه مفيش اجتماعات متسجلة عشان نعرض الرسم البياني</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('attendance')}
                    className="mt-2 text-[#1B5EA8] dark:text-sky-400 font-semibold hover:underline cursor-pointer"
                  >
                    سجّل أول اجتماع
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto pb-1">
                  <div className="min-w-[420px]">
                    <div className="relative h-60 pt-6 pb-2 border-b border-slate-200 dark:border-slate-800">
                      <div className="absolute inset-x-0 top-8 bottom-2 flex flex-col justify-between pointer-events-none">
                        <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800/80 w-full" />
                        <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800/80 w-full" />
                        <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800/80 w-full" />
                      </div>

                      <div
                        className="relative z-10 grid gap-2 sm:gap-3 items-end h-full"
                        style={{
                          gridTemplateColumns: `repeat(${recentSessions.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {recentSessions.map((item, idx) => {
                          const total = item.present + item.absent + item.excused;
                          const presentH = Math.round((item.present / maxBarValue) * 156);
                          const excusedH = Math.round((item.excused / maxBarValue) * 156);
                          const absentH = Math.round((item.absent / maxBarValue) * 156);
                          const isHovered = hoveredIdx === idx;

                          return (
                            <div
                              key={item.session.id}
                              onClick={() => setHoveredIdx(hoveredIdx === idx ? null : idx)}
                              onMouseEnter={() => setHoveredIdx(idx)}
                              onMouseLeave={() => setHoveredIdx(null)}
                              className="flex flex-col items-center justify-end h-full relative group cursor-pointer"
                            >
                              {isHovered && (
                                <div className="anim-pop-in absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 w-44 sm:w-48 bg-[#081C38] text-white rounded-xl p-3 text-xs shadow-lg pointer-events-none border border-slate-700">
                                  <div className="font-semibold truncate">{item.session.title}</div>
                                  <div className="text-slate-300 text-[11px] mb-1.5">
                                    {formatArabicDate(item.session.date)}
                                  </div>
                                  <div className="flex justify-between tabular-nums font-medium text-emerald-300">
                                    <span>حاضر: {item.present}</span>
                                    <span>{item.rate}%</span>
                                  </div>
                                  <div className="flex justify-between text-slate-300 tabular-nums mt-0.5">
                                    <span>معتذر: {item.excused}</span>
                                    <span>غائب: {item.absent}</span>
                                  </div>
                                </div>
                              )}

                              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums mb-1.5">
                                {total > 0 ? `${item.rate}%` : '—'}
                              </div>
                              <div
                                style={{ animationDelay: `${idx * 45}ms` }}
                                className="anim-bar-grow w-7 sm:w-9 flex flex-col-reverse rounded-t-md overflow-hidden bg-slate-100/90 dark:bg-slate-800/70 transition-transform duration-150 group-hover:scale-[1.06]"
                              >
                                {presentH > 0 && (
                                  <div
                                    style={{ height: `${presentH}px` }}
                                    className="w-full bg-emerald-600"
                                  />
                                )}
                                {excusedH > 0 && (
                                  <div
                                    style={{ height: `${excusedH}px` }}
                                    className="w-full bg-amber-500"
                                  />
                                )}
                                {absentH > 0 && (
                                  <div
                                    style={{ height: `${absentH}px` }}
                                    className="w-full bg-red-500"
                                  />
                                )}
                                {total === 0 && (
                                  <div className="h-2 w-full bg-slate-200 dark:bg-slate-700" />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div
                      className="grid gap-2 sm:gap-3 pt-2.5"
                      style={{
                        gridTemplateColumns: `repeat(${recentSessions.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {recentSessions.map((item) => (
                        <div
                          key={`${item.session.id}-label`}
                          className="text-center text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono-tabular"
                          title={item.session.date}
                        >
                          {item.session.date.slice(5)}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Gender & Groups Breakdown */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  توزيعة الشباب والبنات والأسَر
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
                  نسبة العدد الموجود في كل أسرة ومرحلة
                </p>

                {/* SVG Donut Ring */}
                <div className="flex items-center gap-5 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="relative w-24 h-24 shrink-0">
                    <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="12"
                        className="text-slate-100 dark:text-slate-800"
                      />
                      {activeMembers.length > 0 && (
                        <>
                          <circle
                            cx="50"
                            cy="50"
                            r="38"
                            fill="none"
                            stroke="#1B5EA8"
                            strokeWidth="12"
                            strokeDasharray={`${(maleCount / activeMembers.length) * 238.76} 238.76`}
                            className="dark:stroke-sky-500"
                          />
                          <circle
                            cx="50"
                            cy="50"
                            r="38"
                            fill="none"
                            stroke="#D97706"
                            strokeWidth="12"
                            strokeDasharray={`${(femaleCount / activeMembers.length) * 238.76} 238.76`}
                            strokeDashoffset={-((maleCount / activeMembers.length) * 238.76)}
                            className="dark:stroke-amber-400"
                          />
                        </>
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {activeMembers.length}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 flex-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#1B5EA8] dark:bg-sky-500 inline-block" />
                        شباب
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {maleCount} (
                        {activeMembers.length > 0
                          ? Math.round((maleCount / activeMembers.length) * 100)
                          : 0}
                        %)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                        <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 dark:bg-amber-400 inline-block" />
                        بنات
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {femaleCount} (
                        {activeMembers.length > 0
                          ? Math.round((femaleCount / activeMembers.length) * 100)
                          : 0}
                        %)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {groupDistribution.map((g) => {
                    const pct =
                      activeMembers.length > 0
                        ? Math.round((g.total / activeMembers.length) * 100)
                        : 0;
                    return (
                      <div key={g.name}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                            {g.name}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {g.total} ({g.male} شباب · {g.female} بنات)
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-[#1B5EA8] dark:bg-sky-500 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Panels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 lg:gap-6">
            {/* Urgent Follow-ups */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    ناس محتاجين نسأل عليهم ضروري
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    شباب وبنات غابوا {church.absenceAlertThreshold} مرات ورا بعض أو أكتر
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('visitations')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B5EA8] dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span>صفحة الافتقاد</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              {urgentFollowUps.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
                  مفيش حد غايب غياب متكرر دلوقتي، الكل تمام.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {urgentFollowUps.slice(0, 6).map((stat) => {
                    const waUrl = buildWhatsappLink(
                      stat.member.phone,
                      formatWhatsappMessage(
                        church.whatsappTemplate,
                        stat.member.fullName,
                        church.meetingName
                      )
                    );
                    return (
                      <div
                        key={stat.member.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {stat.member.fullName}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span>{stat.member.group}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-red-600 dark:text-red-400 font-medium tabular-nums">
                              غاب {stat.consecutiveAbsences} مرات ورا بعض
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-medium hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>واتساب</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onQuickVisitation(stat.member)}
                            className="px-3 py-1.5 rounded-lg bg-[#1B5EA8] text-white text-xs font-medium hover:bg-[#164E8D] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            سجّل افتقاد
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Birthdays & Top Consistent Attendees */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {rightPanelTab === 'birthdays' ? 'أعياد الميلاد اللي جاية' : 'أكتر ناس مواظبين'}
                </h3>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRightPanelTab('birthdays')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      rightPanelTab === 'birthdays'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    أعياد الميلاد ({upcomingBirthdays.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanelTab('top')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      rightPanelTab === 'top'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    المواظبين
                  </button>
                </div>
              </div>

              {rightPanelTab === 'birthdays' ? (
                upcomingBirthdays.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    <Cake className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    مفيش أعياد ميلاد مسجلة في الـ 30 يوم اللي جايين.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {upcomingBirthdays.slice(0, 6).map(({ member, daysUntil }) => {
                      const wishMsg = `كل سنة وأنت طيب وبألف خير يا ${member.fullName.split(' ')[0]}! بنصلي لك بسنة حلوة مليانة فرح ونعمة من ربنا.`;
                      const waUrl = buildWhatsappLink(member.phone, wishMsg);
                      return (
                        <div
                          key={member.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {member.fullName}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              <span>{member.group}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 dark:text-amber-400 font-medium">
                                {daysUntil === 0
                                  ? 'عيد ميلاده النهارده!'
                                  : daysUntil === 1
                                  ? 'بكرة'
                                  : `بعد ${daysUntil} يوم`}
                              </span>
                            </div>
                          </div>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors whitespace-nowrap shrink-0"
                            >
                              <Cake className="w-3.5 h-3.5" />
                              <span>عيد عليه واتساب</span>
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )
              ) : topConsistent.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  سجّل حضور الاجتماعات الأول عشان تشوف أكتر ناس مواظبين.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topConsistent.map((stat, i) => (
                    <div
                      key={stat.member.id}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#1B5EA8] dark:text-sky-300 text-xs font-mono-tabular font-bold flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {stat.member.fullName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {stat.member.group}
                          </div>
                        </div>
                      </div>
                      <div className="text-left shrink-0 tabular-nums">
                        <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          {stat.attendanceRate}%
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {stat.presentCount} من {stat.totalSessionsTracked} اجتماع
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
