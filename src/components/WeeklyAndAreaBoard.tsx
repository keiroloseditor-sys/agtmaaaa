import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  CalendarDays,
  Check,
  Clock,
  Download,
  MapPin,
  MessageCircle,
  Search,
  Table2,
  X,
} from 'lucide-react';
import {
  buildWhatsappLink,
  CHURCH_AREAS,
  ChurchArea,
  computeMemberStats,
  computeSessionAnalytics,
  exportToCsv,
  extractMemberArea,
  formatArabicDate,
  formatWhatsappMessage,
} from '../lib/utils';
import {
  AppView,
  AttendanceRecord,
  AttendanceStatus,
  Church,
  Gender,
  MeetingSession,
  YouthMember,
} from '../types';

interface WeeklyAndAreaBoardProps {
  church: Church;
  members: YouthMember[];
  sessions: MeetingSession[];
  attendance: AttendanceRecord[];
  onNavigate: (view: AppView) => void;
  onOpenMemberProfile?: (memberId: string) => void;
}

function formatDaySlashMonth(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const day = Number(parts[2]);
  const month = Number(parts[1]);
  if (!day || !month) return dateStr;
  return `${day}/${month}`;
}

function getArabicWeekdayName(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(date);
}

export const WeeklyAndAreaBoard: React.FC<WeeklyAndAreaBoardProps> = ({
  church,
  members,
  sessions,
  attendance,
  onNavigate,
  onOpenMemberProfile,
}) => {
  const sessionsNewestFirst = useMemo(
    () => [...sessions].sort((a, b) => b.date.localeCompare(a.date)),
    [sessions]
  );

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [viewMode, setViewMode] = useState<'week' | 'matrix'>('week');
  const [searchQuery, setSearchQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | Gender>('all');
  const [areaFilter, setAreaFilter] = useState<'all' | ChurchArea>('all');
  // Default to showing attendees ("اللي جم") when selecting a week
  const [statusFilter, setStatusFilter] = useState<
    'present' | 'all' | 'absent' | 'excused' | 'unmarked'
  >('present');
  const [areaTotalsScope, setAreaTotalsScope] = useState<'selected_week' | 'all_weeks'>(
    'selected_week'
  );

  const activeMembers = useMemo(() => members.filter((m) => m.active), [members]);

  const effectiveDate = useMemo(() => {
    if (selectedDate) return selectedDate;
    return sessionsNewestFirst[0]?.date || '';
  }, [selectedDate, sessionsNewestFirst]);

  const activeWeekSession = useMemo(() => {
    if (!effectiveDate) return null;
    return sessionsNewestFirst.find((s) => s.date === effectiveDate) || null;
  }, [sessionsNewestFirst, effectiveDate]);

  const matrixSessions = useMemo(
    () => [...sessions].sort((a, b) => a.date.localeCompare(b.date)).slice(-8),
    [sessions]
  );

  const attendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendance) {
      map.set(`${r.sessionId}_${r.memberId}`, r);
    }
    return map;
  }, [attendance]);

  const sessionAnalyticsList = useMemo(
    () => computeSessionAnalytics(sessions, members, attendance),
    [sessions, members, attendance]
  );

  const memberStatsMap = useMemo(() => {
    const stats = computeMemberStats(
      members,
      sessions,
      attendance,
      church.absenceAlertThreshold
    );
    return new Map(stats.map((s) => [s.member.id, s]));
  }, [members, sessions, attendance, church.absenceAlertThreshold]);

  // Weekly counts before status/search filters (respecting gender/area? keep overall week summary accurate)
  const weekSummary = useMemo(() => {
    if (!activeWeekSession) {
      return {
        present: 0,
        malePresent: 0,
        femalePresent: 0,
        absent: 0,
        excused: 0,
        unmarked: 0,
        rate: 0,
      };
    }
    let present = 0;
    let malePresent = 0;
    let femalePresent = 0;
    let absent = 0;
    let excused = 0;
    let unmarked = 0;

    for (const m of activeMembers) {
      const rec = attendanceMap.get(`${activeWeekSession.id}_${m.id}`);
      if (!rec) unmarked += 1;
      else if (rec.status === 'present') {
        present += 1;
        if (m.gender === 'male') malePresent += 1;
        else femalePresent += 1;
      } else if (rec.status === 'absent') {
        absent += 1;
      } else if (rec.status === 'excused') {
        excused += 1;
      }
    }
    const rate =
      activeMembers.length > 0 ? Math.round((present / activeMembers.length) * 100) : 0;
    return { present, malePresent, femalePresent, absent, excused, unmarked, rate };
  }, [activeWeekSession, activeMembers, attendanceMap]);

  // Filtered member rows shown in the roster section
  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeMembers
      .filter((m) => {
        if (genderFilter !== 'all' && m.gender !== genderFilter) return false;
        const area = extractMemberArea(m.address);
        if (areaFilter !== 'all' && area !== areaFilter) return false;

        if (viewMode === 'week' && activeWeekSession && statusFilter !== 'all') {
          const rec = attendanceMap.get(`${activeWeekSession.id}_${m.id}`);
          if (statusFilter === 'unmarked' && rec) return false;
          if (statusFilter !== 'unmarked' && rec?.status !== statusFilter) {
            return false;
          }
        }

        if (q) {
          return (
            m.fullName.toLowerCase().includes(q) ||
            m.memberCode.toLowerCase().includes(q) ||
            m.group.toLowerCase().includes(q) ||
            area.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  }, [
    activeMembers,
    genderFilter,
    areaFilter,
    viewMode,
    activeWeekSession,
    statusFilter,
    attendanceMap,
    searchQuery,
  ]);

  // Directly beneath: Area counts & percentages for the selected Thursday (or all weeks)
  const scopedSessionForAreas =
    areaTotalsScope === 'selected_week' ? activeWeekSession : null;

  const areaStats = useMemo(() => {
    const raw = CHURCH_AREAS.map((areaName) => {
      const areaMembers = activeMembers.filter(
        (m) => extractMemberArea(m.address) === areaName
      );
      const maleTotal = areaMembers.filter((m) => m.gender === 'male').length;
      const femaleTotal = areaMembers.filter((m) => m.gender === 'female').length;

      let attendedTotal = 0;
      let maleAttended = 0;
      let femaleAttended = 0;
      let absentCount = 0;
      let totalTrackedSlots = 0;

      if (areaTotalsScope === 'selected_week' && scopedSessionForAreas) {
        for (const m of areaMembers) {
          const rec = attendanceMap.get(`${scopedSessionForAreas.id}_${m.id}`);
          if (rec) {
            totalTrackedSlots += 1;
            if (rec.status === 'present') {
              attendedTotal += 1;
              if (m.gender === 'male') maleAttended += 1;
              else femaleAttended += 1;
            } else if (rec.status === 'absent') {
              absentCount += 1;
            }
          }
        }
      } else if (areaTotalsScope === 'all_weeks') {
        for (const m of areaMembers) {
          const stat = memberStatsMap.get(m.id);
          const p = stat?.presentCount ?? 0;
          const t = stat?.totalSessionsTracked ?? 0;
          attendedTotal += p;
          absentCount += stat?.absentCount ?? 0;
          totalTrackedSlots += t;
          if (m.gender === 'male') maleAttended += p;
          else femaleAttended += p;
        }
      }

      // Attendance rate within this area
      const areaRate =
        areaTotalsScope === 'selected_week'
          ? scopedSessionForAreas && areaMembers.length > 0
            ? Math.round((attendedTotal / areaMembers.length) * 100)
            : 0
          : totalTrackedSlots > 0
          ? Math.round((attendedTotal / totalTrackedSlots) * 100)
          : 0;

      return {
        area: areaName,
        totalMembers: areaMembers.length,
        maleTotal,
        femaleTotal,
        attendedTotal,
        maleAttended,
        femaleAttended,
        absentCount,
        areaRate,
      };
    });

    const grandTotalAttended = raw.reduce((sum, item) => sum + item.attendedTotal, 0);

    return raw.map((item) => ({
      ...item,
      shareRate:
        grandTotalAttended > 0
          ? Math.round((item.attendedTotal / grandTotalAttended) * 100)
          : 0,
    }));
  }, [
    activeMembers,
    areaTotalsScope,
    scopedSessionForAreas,
    attendanceMap,
    memberStatsMap,
  ]);

  const totalAreaAttendees = useMemo(
    () => areaStats.reduce((sum, item) => sum + item.attendedTotal, 0),
    [areaStats]
  );

  const selectedDayLabel = effectiveDate
    ? `${getArabicWeekdayName(effectiveDate)} ${formatDaySlashMonth(effectiveDate)}`
    : 'اختار الخميس';

  const handleExportCsv = () => {
    if (viewMode === 'week' && activeWeekSession) {
      const headers = ['الكود', 'الاسم', 'النوع', 'الأسرة', 'المنطقة', 'الحالة', 'ملاحظة'];
      const statusText: Record<AttendanceStatus, string> = {
        present: 'حاضر',
        absent: 'غائب',
        excused: 'معتذر',
      };
      const rows = filteredMembers.map((m) => {
        const rec = attendanceMap.get(`${activeWeekSession.id}_${m.id}`);
        return [
          m.memberCode,
          m.fullName,
          m.gender === 'male' ? 'شاب' : 'بنت',
          m.group,
          extractMemberArea(m.address),
          rec ? statusText[rec.status] : 'متسجلش',
          rec?.note || '',
        ];
      });
      exportToCsv(`attendance_${activeWeekSession.date}.csv`, headers, rows);
      return;
    }

    const headers = [
      'الكود',
      'الاسم',
      'النوع',
      'الأسرة',
      'المنطقة',
      ...matrixSessions.map((s) => `${formatDaySlashMonth(s.date)} (${s.date})`),
      'إجمالي الحضور',
      'نسبة الحضور',
    ];
    const statusText: Record<AttendanceStatus, string> = {
      present: 'حاضر',
      absent: 'غائب',
      excused: 'معتذر',
    };
    const rows = filteredMembers.map((m) => {
      const stat = memberStatsMap.get(m.id);
      return [
        m.memberCode,
        m.fullName,
        m.gender === 'male' ? 'شاب' : 'بنت',
        m.group,
        extractMemberArea(m.address),
        ...matrixSessions.map((s) => {
          const rec = attendanceMap.get(`${s.id}_${m.id}`);
          return rec ? statusText[rec.status] : '—';
        }),
        stat ? `${stat.presentCount}/${stat.totalSessionsTracked}` : '0/0',
        `${stat?.attendanceRate ?? 0}%`,
      ];
    });
    exportToCsv(`weekly_attendance_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#081C38] dark:border-t-sky-500 rounded-2xl overflow-hidden shadow-xs">
      {/* 1. TOP ZONE: Header + Thursday Selector */}
      <div className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#081C38] dark:text-white flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-[#1B5EA8] dark:text-sky-400 shrink-0" />
              <span>سجل الحضور والمناطق</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              اختار الخميس عشان تشوف أسماء اللي حضروا الاجتماع وتحتها على طول أرقام ونسب الحضور في كل منطقة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'week'
                    ? 'bg-white dark:bg-slate-900 text-[#081C38] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>خميس محدد</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'matrix'
                    ? 'bg-white dark:bg-slate-900 text-[#081C38] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>جدول كل الأسابيع</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="btn-lift inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] cursor-pointer whitespace-nowrap shrink-0"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>تسجيل حضور جديد</span>
            </button>

            {sessions.length > 0 && activeMembers.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="btn-lift inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
            )}
          </div>
        </div>

        {/* Thursday Pickers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="thursday-session-select"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              اختار سجل حضور الخميس
            </label>
            <select
              id="thursday-session-select"
              value={activeWeekSession?.date || ''}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setViewMode('week');
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1B5EA8]"
            >
              {sessionsNewestFirst.length === 0 ? (
                <option value="">لسه مفيش اجتماعات متسجلة</option>
              ) : (
                sessionsNewestFirst.map((s) => (
                  <option key={s.id} value={s.date}>
                    {getArabicWeekdayName(s.date)} {formatDaySlashMonth(s.date)} —{' '}
                    {formatArabicDate(s.date)} ({s.title})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="thursday-date-picker"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              أو حدد التاريخ من النتيجة (مثلاً 11/10)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="thursday-date-picker"
                type="date"
                value={effectiveDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setViewMode('week');
                }}
                className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1B5EA8]"
              />
            </div>
          </div>
        </div>

        {/* Quick Thursday Buttons */}
        {sessionsNewestFirst.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
              الأسابيع:
            </span>
            {sessionsNewestFirst.slice(0, 12).map((s) => {
              const analytics = sessionAnalyticsList.find((a) => a.session.id === s.id);
              const isSelected = effectiveDate === s.date;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedDate(s.date);
                    setViewMode('week');
                  }}
                  className={`btn-lift shrink-0 px-3 py-1.5 rounded-xl border text-right transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#081C38] border-[#081C38] text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#1B5EA8]'
                  }`}
                >
                  <div className="text-xs font-bold font-mono-tabular">
                    {getArabicWeekdayName(s.date)} {formatDaySlashMonth(s.date)}
                  </div>
                  <div
                    className={`text-[11px] tabular-nums ${
                      isSelected ? 'text-sky-200' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    حضر {analytics?.present ?? 0} · {analytics?.rate ?? 0}%
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. MIDDLE ZONE (Same Box): Attendees List ("الناس اللي جت") */}
      <div className="border-t border-slate-200 dark:border-slate-800">
        {/* Summary & Filters Strip */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {viewMode === 'week'
                  ? `أسماء الحضور — ${selectedDayLabel}`
                  : 'جدول سجل الحضور لكل الأسابيع'}
              </h3>
              {viewMode === 'week' && activeWeekSession && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                  <span>{formatArabicDate(activeWeekSession.date)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeWeekSession.title}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    حضر: {weekSummary.present} ({weekSummary.malePresent} شباب ·{' '}
                    {weekSummary.femalePresent} بنات)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    نسبة الحضور: {weekSummary.rate}%
                  </span>
                </div>
              )}
            </div>

            {viewMode === 'week' && activeWeekSession && (
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl self-start md:self-auto">
                {(
                  [
                    ['present', `اللي جم (${weekSummary.present})`],
                    ['all', `الكل (${activeMembers.length})`],
                    ['absent', `غائب (${weekSummary.absent})`],
                    ['excused', `معتذر (${weekSummary.excused})`],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      statusFilter === val
                        ? 'bg-white dark:bg-slate-900 text-[#081C38] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="دوّر بالاسم أو الكود..."
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1B5EA8]"
              />
            </div>

            <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-auto">
              {(
                [
                  ['all', 'الكل'],
                  ['male', 'شباب'],
                  ['female', 'بنات'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setGenderFilter(val)}
                  className={`px-3 py-1.5 sm:py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center ${
                    genderFilter === val
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value as 'all' | ChurchArea)}
              className="flex-1 sm:flex-initial min-w-[175px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">كل المناطق</option>
              {CHURCH_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>

            {areaFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setAreaFilter('all')}
                className="text-xs font-semibold text-[#1B5EA8] dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                عرض كل المناطق
              </button>
            )}
          </div>
        </div>

        {/* Roster Body */}
        {sessions.length === 0 ? (
          <div className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
            لسه مفيش اجتماعات متسجلة. افتح صفحة تسجيل الحضور عشان تسجل أول خميس.
            <div>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="mt-2.5 text-xs font-semibold text-[#1B5EA8] dark:text-sky-400 hover:underline cursor-pointer"
              >
                افتح تسجيل الحضور والغياب
              </button>
            </div>
          </div>
        ) : viewMode === 'week' && !activeWeekSession ? (
          <div className="py-10 px-4 text-center space-y-2.5">
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              مفيش اجتماع متسجل بتاريخ {selectedDayLabel} ({formatArabicDate(effectiveDate)})
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              اختار خميس متسجل من الأسابيع اللي فوق، أو سجّل حضور الأسبوع ده.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="btn-lift inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] cursor-pointer"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>سجّل حضور الأسبوع ده</span>
            </button>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {statusFilter === 'present' && weekSummary.present === 0
              ? 'مفيش حضور متسجل للأسبوع ده لسه.'
              : 'مفيش أسماء مطابقة للاختيار أو البحث ده.'}
          </div>
        ) : viewMode === 'week' && activeWeekSession ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
            {filteredMembers.map((member, idx) => {
              const rec = attendanceMap.get(`${activeWeekSession.id}_${member.id}`);
              const area = extractMemberArea(member.address);
              const waUrl =
                rec?.status === 'absent'
                  ? buildWhatsappLink(
                      member.phone,
                      formatWhatsappMessage(
                        church.whatsappTemplate,
                        member.fullName,
                        church.meetingName
                      )
                    )
                  : null;

              return (
                <div
                  key={member.id}
                  className="px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center font-mono-tabular text-xs font-semibold text-slate-400 shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenMemberProfile ? (
                          <button
                            type="button"
                            onClick={() => onOpenMemberProfile(member.id)}
                            className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-[#1B5EA8] dark:hover:text-sky-400 hover:underline truncate cursor-pointer text-right"
                          >
                            {member.fullName}
                          </button>
                        ) : (
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {member.fullName}
                          </span>
                        )}
                        <span className="font-mono-tabular text-[11px] text-slate-400">
                          {member.memberCode}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>{member.gender === 'male' ? 'شاب' : 'بنت'}</span>
                        {member.gender === 'male' && member.isDeacon && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1B5EA8] dark:text-sky-400 font-semibold">
                              شماس
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="text-teal-700 dark:text-teal-400 font-medium">
                          {area}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{member.group}</span>
                        {rec?.note && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-700 dark:text-sky-400">
                              ملاحظة: {rec.note}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="رسالة افتقاد واتساب"
                        className="p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg whitespace-nowrap ${
                        rec?.status === 'present'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : rec?.status === 'absent'
                          ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                          : rec?.status === 'excused'
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {rec?.status === 'present'
                        ? 'حاضر'
                        : rec?.status === 'absent'
                        ? 'غائب'
                        : rec?.status === 'excused'
                        ? 'معتذر'
                        : 'متسجلش'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* All-Weeks Matrix Table */
          <>
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMembers.map((member) => {
                const stat = memberStatsMap.get(member.id);
                const area = extractMemberArea(member.address);
                return (
                  <div key={member.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {onOpenMemberProfile ? (
                          <button
                            type="button"
                            onClick={() => onOpenMemberProfile(member.id)}
                            className="text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-[#1B5EA8] dark:hover:text-sky-400 hover:underline truncate cursor-pointer text-right block max-w-full"
                          >
                            {member.fullName}
                          </button>
                        ) : (
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {member.fullName}
                          </div>
                        )}
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{member.gender === 'male' ? 'شاب' : 'بنت'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{area}</span>
                        </div>
                      </div>
                      <span className="text-xs font-bold font-mono-tabular text-[#1B5EA8] dark:text-sky-300 shrink-0">
                        {stat?.presentCount ?? 0}/{stat?.totalSessionsTracked ?? 0} (
                        {stat?.attendanceRate ?? 0}%)
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {matrixSessions.map((s) => {
                        const rec = attendanceMap.get(`${s.id}_${member.id}`);
                        const badgeClass =
                          rec?.status === 'present'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                            : rec?.status === 'absent'
                            ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
                            : rec?.status === 'excused'
                            ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                            : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
                        return (
                          <span
                            key={s.id}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold font-mono-tabular ${badgeClass}`}
                          >
                            <span>{formatDaySlashMonth(s.date)}</span>
                            <span>
                              {rec?.status === 'present'
                                ? '✓'
                                : rec?.status === 'absent'
                                ? '✕'
                                : rec?.status === 'excused'
                                ? 'م'
                                : '—'}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-4 whitespace-nowrap">الشاب / البنت</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">المنطقة</th>
                    {matrixSessions.map((s) => (
                      <th
                        key={s.id}
                        className="py-2.5 px-2.5 text-center whitespace-nowrap font-mono-tabular"
                        title={`${s.title} (${formatArabicDate(s.date)})`}
                      >
                        <div>{formatDaySlashMonth(s.date)}</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          {getArabicWeekdayName(s.date)}
                        </div>
                      </th>
                    ))}
                    <th className="py-2.5 px-4 text-center whitespace-nowrap">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredMembers.map((member) => {
                    const stat = memberStatsMap.get(member.id);
                    const area = extractMemberArea(member.address);
                    return (
                      <tr
                        key={member.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-2.5 px-4">
                          {onOpenMemberProfile ? (
                            <button
                              type="button"
                              onClick={() => onOpenMemberProfile(member.id)}
                              className="font-semibold text-slate-900 dark:text-slate-100 hover:text-[#1B5EA8] dark:hover:text-sky-400 hover:underline cursor-pointer text-right"
                            >
                              {member.fullName}
                            </button>
                          ) : (
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {member.fullName}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {member.gender === 'male' ? 'شاب' : 'بنت'}
                            {member.gender === 'male' && member.isDeacon ? ' · شماس' : ''} ·{' '}
                            {member.group}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {area}
                        </td>
                        {matrixSessions.map((s) => {
                          const rec = attendanceMap.get(`${s.id}_${member.id}`);
                          return (
                            <td key={s.id} className="py-2.5 px-2 text-center">
                              {rec?.status === 'present' ? (
                                <span
                                  title="حاضر"
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold"
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                </span>
                              ) : rec?.status === 'absent' ? (
                                <span
                                  title="غائب"
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-300 font-bold"
                                >
                                  <X className="w-3.5 h-3.5 stroke-[2.5]" />
                                </span>
                              ) : rec?.status === 'excused' ? (
                                <span
                                  title="معتذر"
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold"
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-4 text-center whitespace-nowrap font-mono-tabular">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {stat?.attendanceRate ?? 0}%
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 mr-1">
                            ({stat?.presentCount ?? 0}/{stat?.totalSessionsTracked ?? 0})
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 3. BOTTOM ZONE (Directly Underneath inside the EXACT SAME BOX): 5 Areas Counts & Percentages */}
      <div className="border-t-2 border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#081C38] dark:text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#0D9488] dark:text-teal-400 shrink-0" />
              <span>
                حضور كل منطقة —{' '}
                {areaTotalsScope === 'selected_week' ? selectedDayLabel : 'إجمالي كل الأسابيع'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              إجمالي الحضور في المناطق: <strong className="text-slate-800 dark:text-slate-200">{totalAreaAttendees}</strong> · اضغط على أي منطقة لعرض أسماء اللي جم منها فوق
            </p>
          </div>

          <div className="flex items-center p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setAreaTotalsScope('selected_week')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                areaTotalsScope === 'selected_week'
                  ? 'bg-white dark:bg-slate-900 text-[#081C38] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {effectiveDate ? `خميس ${formatDaySlashMonth(effectiveDate)}` : 'الأسبوع المحدد'}
            </button>
            <button
              type="button"
              onClick={() => setAreaTotalsScope('all_weeks')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                areaTotalsScope === 'all_weeks'
                  ? 'bg-white dark:bg-slate-900 text-[#081C38] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              كل الأسابيع
            </button>
          </div>
        </div>

        {/* Clean Stacked Area Breakdown Table / Rows */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {areaStats.map((item) => {
            const isActiveFilter = areaFilter === item.area;
            return (
              <button
                key={item.area}
                type="button"
                onClick={() => {
                  setAreaFilter((prev) => (prev === item.area ? 'all' : item.area));
                  setViewMode('week');
                }}
                className={`w-full text-right px-4 py-3.5 transition-colors cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  isActiveFilter
                    ? 'bg-sky-50/90 dark:bg-sky-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                {/* Area Name & Registered Breakdown */}
                <div className="min-w-0 md:w-1/3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-bold ${
                        isActiveFilter
                          ? 'text-[#1B5EA8] dark:text-sky-300'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {item.area}
                    </span>
                    {isActiveFilter && (
                      <span className="text-[11px] font-semibold text-[#1B5EA8] dark:text-sky-400">
                        (معروضة فوق)
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    المسجلين في المنطقة: {item.totalMembers} ({item.maleTotal} شباب ·{' '}
                    {item.femaleTotal} بنات)
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="flex-1 max-w-md space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                      شباب جه: <strong>{item.maleAttended}</strong> · بنات جت:{' '}
                      <strong>{item.femaleAttended}</strong>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      من حضور اليوم: {item.shareRate}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isActiveFilter ? 'bg-[#1B5EA8]' : 'bg-[#0D9488]'
                      }`}
                      style={{ width: `${Math.min(100, item.areaRate)}%` }}
                    />
                  </div>
                </div>

                {/* Bold Count + Percentage */}
                <div className="flex items-baseline justify-between md:justify-end gap-4 shrink-0 tabular-nums md:min-w-[170px]">
                  <div className="text-right md:text-left">
                    <span className="font-display text-xl font-bold text-[#081C38] dark:text-white">
                      {item.attendedTotal}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
                      {areaTotalsScope === 'selected_week' ? 'حضروا' : 'حضور'}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#0D9488] dark:text-teal-400 font-mono-tabular min-w-[48px] text-left">
                    {item.areaRate}%
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
