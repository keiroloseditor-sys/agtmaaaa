import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarPlus,
  Check,
  Clock,
  Download,
  Lock,
  MessageSquarePlus,
  QrCode,
  Search,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useActionToast } from './ActionToast';
import {
  CHURCH_AREAS,
  ChurchArea,
  exportToCsv,
  extractMemberArea,
  formatArabicDate,
  getTodayIso,
} from '../lib/utils';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  bulkMarkAttendance,
  createSession,
  deleteSession,
  markAttendance,
  updateSession,
} from '../services/churchService';
import {
  AttendanceRecord,
  AttendanceStatus,
  Church,
  MeetingSession,
  YouthMember,
} from '../types';

interface AttendanceViewProps {
  church: Church;
  user: User;
  members: YouthMember[];
  sessions: MeetingSession[];
  attendance: AttendanceRecord[];
  onNavigateToMembers: () => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  church,
  user,
  members,
  sessions,
  attendance,
  onNavigateToMembers,
}) => {
  const { showToast } = useActionToast();
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [areaFilter, setAreaFilter] = useState<'all' | ChurchArea>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus | 'unmarked'>('all');

  const [quickCode, setQuickCode] = useState('');
  const [quickFeedback, setQuickFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [showNewSessionModal, setShowNewSessionModal] = useState(false);
  const [newTitle, setNewTitle] = useState(church.meetingName || 'اجتماع الشباب الأسبوعي');
  const [newDate, setNewDate] = useState(getTodayIso());
  const [newSpeaker, setNewSpeaker] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [creatingSession, setCreatingSession] = useState(false);

  const [noteTarget, setNoteTarget] = useState<{
    member: YouthMember;
    status: AttendanceStatus;
    note: string;
  } | null>(null);
  const [busyBulk, setBusyBulk] = useState(false);
  const [justMarked, setJustMarked] = useState<{
    memberId: string;
    status: AttendanceStatus;
    tick: number;
  } | null>(null);

  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null;
    if (selectedSessionId) {
      const found = sessions.find((s) => s.id === selectedSessionId);
      if (found) return found;
    }
    return sessions[0];
  }, [sessions, selectedSessionId]);

  const activeMembers = useMemo(() => members.filter((m) => m.active), [members]);

  const sessionAttendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    if (!activeSession) return map;
    for (const r of attendance) {
      if (r.sessionId === activeSession.id) {
        map.set(r.memberId, r);
      }
    }
    return map;
  }, [attendance, activeSession]);

  const sessionCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let excused = 0;
    let unmarked = 0;
    for (const m of activeMembers) {
      const rec = sessionAttendanceMap.get(m.id);
      if (!rec) unmarked += 1;
      else if (rec.status === 'present') present += 1;
      else if (rec.status === 'absent') absent += 1;
      else if (rec.status === 'excused') excused += 1;
    }
    const rate =
      activeMembers.length > 0 ? Math.round((present / activeMembers.length) * 100) : 0;
    return { present, absent, excused, unmarked, rate };
  }, [activeMembers, sessionAttendanceMap]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeMembers.filter((m) => {
      if (genderFilter !== 'all' && m.gender !== genderFilter) return false;
      if (groupFilter !== 'all' && m.group !== groupFilter) return false;
      const area = extractMemberArea(m.address);
      if (areaFilter !== 'all' && area !== areaFilter) return false;
      const rec = sessionAttendanceMap.get(m.id);
      if (statusFilter === 'unmarked' && rec) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'unmarked' &&
        rec?.status !== statusFilter
      ) {
        return false;
      }
      if (q) {
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          m.phone.includes(q) ||
          area.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeMembers, genderFilter, groupFilter, areaFilter, statusFilter, searchQuery, sessionAttendanceMap]);

  const isOwner =
    church.ownerId === user.uid || user.email === BOOTSTRAPPED_ADMIN_EMAIL;
  const sessionLocked = activeSession?.status === 'closed' && !isOwner;

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDate) return;
    setCreatingSession(true);
    try {
      const id = await createSession(church, user, {
        title: newTitle,
        date: newDate,
        speaker: newSpeaker,
        topic: newTopic,
        notes: newNotes,
      });
      setSelectedSessionId(id);
      setShowNewSessionModal(false);
      showToast({
        kind: 'success',
        title: 'تم فتح اجتماع جديد',
        subtitle: `${newTitle} · ${newDate}`,
      });
      setNewSpeaker('');
      setNewTopic('');
      setNewNotes('');
    } finally {
      setCreatingSession(false);
    }
  };

  const handleMark = async (member: YouthMember, status: AttendanceStatus, note?: string) => {
    if (!activeSession || sessionLocked) return;
    const tick = Date.now();
    setJustMarked({ memberId: member.id, status, tick });
    window.setTimeout(() => {
      setJustMarked((prev) => (prev && prev.tick === tick ? null : prev));
    }, 900);

    const statusMeta: Record<AttendanceStatus, { kind: 'present' | 'excused' | 'absent'; title: string }> = {
      present: { kind: 'present', title: 'تم الحضور' },
      excused: { kind: 'excused', title: 'تم تسجيل اعتذار' },
      absent: { kind: 'absent', title: 'تم تسجيل غياب' },
    };
    showToast({
      kind: statusMeta[status].kind,
      title: `${statusMeta[status].title}: ${member.fullName}`,
      subtitle: `${member.group} · ${member.memberCode}`,
      durationMs: 2200,
    });

    const existing = sessionAttendanceMap.get(member.id);
    await markAttendance(
      church,
      user,
      activeSession.id,
      member,
      status,
      note !== undefined ? note : existing?.note || '',
      existing
    );
  };

  const handleQuickCodeCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || sessionLocked) return;
    const code = quickCode.trim().toLowerCase();
    if (!code) return;
    const match = activeMembers.find(
      (m) => m.memberCode.toLowerCase() === code || m.phone.slice(-4) === code
    );
    if (!match) {
      setQuickFeedback({
        type: 'error',
        message: `ملقناش حد بالكود "${quickCode.trim()}"`,
      });
      showToast({
        kind: 'error',
        title: 'الكود مش موجود',
        subtitle: `مفيش حد مسجل بالكود "${quickCode.trim()}"`,
      });
      return;
    }
    await handleMark(match, 'present');
    setQuickCode('');
    setQuickFeedback({
      type: 'success',
      message: `تم الحضور: ${match.fullName} (${match.memberCode})`,
    });
  };

  const handleBulkPresent = async () => {
    if (!activeSession || sessionLocked || filteredMembers.length === 0) return;
    setBusyBulk(true);
    try {
      await bulkMarkAttendance(
        church,
        user,
        activeSession.id,
        filteredMembers,
        'present',
        sessionAttendanceMap
      );
      showToast({
        kind: 'present',
        title: `تم تسجيل حضور ${filteredMembers.length} شاب وبنت`,
        subtitle: activeSession.title,
      });
    } finally {
      setBusyBulk(false);
    }
  };

  const handleExportSessionCsv = () => {
    if (!activeSession) return;
    const headers = ['الكود', 'الاسم بالكامل', 'النوع', 'الأسرة', 'المنطقة', 'الحالة', 'ملاحظة'];
    const statusLabels: Record<AttendanceStatus, string> = {
      present: 'حاضر',
      absent: 'غائب',
      excused: 'معتذر',
    };
    const rows = activeMembers.map((m) => {
      const rec = sessionAttendanceMap.get(m.id);
      return [
        m.memberCode,
        m.fullName,
        m.gender === 'male' ? 'شاب' : 'بنت',
        m.group,
        extractMemberArea(m.address),
        rec ? statusLabels[rec.status] : 'لسه متسجلش',
        rec?.note || '',
      ];
    });
    exportToCsv(`attendance_${activeSession.date}.csv`, headers, rows);
    showToast({
      kind: 'success',
      title: 'تم تنزيل شيت الحضور Excel',
      subtitle: activeSession.title,
    });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Session Control Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#0D9488] rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full lg:w-auto">
            <div className="w-full sm:w-auto">
              <label
                htmlFor="session-select"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
              >
                اختار الاجتماع
              </label>
              <select
                id="session-select"
                value={activeSession?.id || ''}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full sm:w-auto sm:min-w-[240px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
              >
                {sessions.length === 0 ? (
                  <option value="">لسه مفيش اجتماعات متسجلة</option>
                ) : (
                  sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.date} — {s.title}
                      {s.status === 'closed' ? ' (مقفول)' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            {activeSession && (
              <div className="pt-0.5 lg:pt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span>{formatArabicDate(activeSession.date)}</span>
                {activeSession.speaker && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>اللي بيتكلم: {activeSession.speaker}</span>
                  </>
                )}
                {activeSession.topic && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[220px] sm:max-w-xs">{activeSession.topic}</span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowNewSessionModal(true)}
              className="btn-lift inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] transition-colors cursor-pointer whitespace-nowrap"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>اجتماع جديد</span>
            </button>

            {activeSession && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const nextStatus = activeSession.status === 'open' ? 'closed' : 'open';
                    void updateSession(church, activeSession.id, {
                      status: nextStatus,
                    });
                    showToast({
                      kind: 'success',
                      title: nextStatus === 'closed' ? 'تم قفل سجل الاجتماع' : 'تم فتح سجل الاجتماع',
                      subtitle: activeSession.title,
                    });
                  }}
                  disabled={activeSession.status === 'closed' && !isOwner}
                  className="btn-lift inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {activeSession.status === 'open' ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>اقفل السجل</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>افتحه تاني</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleExportSessionCsv}
                  className="btn-lift inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>نزّل شيت Excel</span>
                </button>

                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      const deletedTitle = activeSession.title;
                      void deleteSession(church, activeSession.id);
                      setSelectedSessionId('');
                      showToast({
                        kind: 'absent',
                        title: 'تم مسح الاجتماع',
                        subtitle: deletedTitle,
                      });
                    }}
                    title="امسح الاجتماع"
                    className="btn-lift inline-flex items-center justify-center p-2 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Summary Strip */}
        {activeSession && (
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs tabular-nums">
              <div>
                <span className="text-slate-500 dark:text-slate-400">حاضر: </span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                  {sessionCounts.present}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">غائب: </span>
                <span className="font-bold text-red-600 dark:text-red-400 text-sm">
                  {sessionCounts.absent}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">معتذر: </span>
                <span className="font-bold text-amber-600 dark:text-amber-400 text-sm">
                  {sessionCounts.excused}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">لسه متسجلش: </span>
                <span className="font-bold text-slate-700 dark:text-slate-300 text-sm">
                  {sessionCounts.unmarked}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">نسبة الحضور: </span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {sessionCounts.rate}%
                </span>
              </div>
            </div>

            {/* Quick Code Check-In */}
            <form
              onSubmit={(e) => void handleQuickCodeCheckIn(e)}
              className="flex items-center gap-2 w-full lg:w-auto"
            >
              <div className="relative flex-1 sm:flex-initial">
                <QrCode className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickCode}
                  disabled={sessionLocked}
                  onChange={(e) => setQuickCode(e.target.value)}
                  placeholder="تسجيل سريع بالكود (زي YM-101)"
                  className="w-full sm:w-56 pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 font-mono-tabular"
                />
              </div>
              <button
                type="submit"
                disabled={sessionLocked || !quickCode.trim()}
                className="btn-lift px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-600 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                سجّل حضور
              </button>
            </form>
          </div>
        )}

        {quickFeedback && (
          <div
            key={quickFeedback.message}
            className={`mt-3 px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between ${
              quickFeedback.type === 'success'
                ? 'anim-pop-in bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                : 'anim-shake bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-900'
            }`}
          >
            <span>{quickFeedback.message}</span>
            <button
              type="button"
              onClick={() => setQuickFeedback(null)}
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Empty states */}
      {!activeSession ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <CalendarPlus className="w-9 h-9 text-slate-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
            لسه مفيش اجتماعات متسجلة
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
            اعمل اجتماع جديد عشان تبدأ تسجل الحضور والغياب.
          </p>
          <button
            type="button"
            onClick={() => setShowNewSessionModal(true)}
            className="btn-lift inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-sm font-medium cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>اعمل أول اجتماع</span>
          </button>
        </div>
      ) : activeMembers.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <Users className="w-9 h-9 text-slate-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
            لسه مفيش شباب وبنات متسجلين
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
            ضيف الشباب والبنات الأول عشان تقدر تسجل حضورهم في الاجتماع ده.
          </p>
          <button
            type="button"
            onClick={onNavigateToMembers}
            className="btn-lift inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-sm font-medium cursor-pointer"
          >
            <span>روح لصفحة الشباب والبنات</span>
          </button>
        </div>
      ) : (
        /* Filter Toolbar + Attendance Roster */
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="دوّر بالاسم أو الكود أو الموبايل..."
                  className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
                />
              </div>

              <div className="w-full sm:w-auto grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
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
                    className={`btn-lift px-3 py-1.5 sm:py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center ${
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
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="flex-1 sm:flex-initial min-w-[130px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">كل الأسَر والمراحل</option>
                {church.groups
                  .filter((g) => g !== 'ولاد وبنات')
                  .map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
              </select>

              <select
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value as 'all' | ChurchArea)}
                className="flex-1 sm:flex-initial min-w-[155px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">كل المناطق</option>
                {CHURCH_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | AttendanceStatus | 'unmarked')
                }
                className="flex-1 sm:flex-initial min-w-[120px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">كل الحالات</option>
                <option value="unmarked">لسه متسجلش</option>
                <option value="present">حاضر</option>
                <option value="absent">غائب</option>
                <option value="excused">معتذر</option>
              </select>
            </div>

            <button
              type="button"
              disabled={sessionLocked || busyBulk || filteredMembers.length === 0}
              onClick={() => void handleBulkPresent()}
              className="btn-lift w-full lg:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{busyBulk ? 'بنسجل...' : `سجّل الكل حاضر (${filteredMembers.length})`}</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredMembers.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                مفيش حد مطابق للبحث أو الفلتر ده.
              </div>
            ) : (
              filteredMembers.map((member) => {
                const rec = sessionAttendanceMap.get(member.id);
                const status = rec?.status;
                const isRowAnimated = justMarked?.memberId === member.id;
                const markedStatus = isRowAnimated ? justMarked.status : null;

                return (
                  <div
                    key={member.id}
                    className={`px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors ${
                      isRowAnimated ? 'anim-row-highlight' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 shrink-0">
                          {member.memberCode}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {member.fullName}
                        </span>
                        {markedStatus && (
                          <span
                            key={justMarked?.tick}
                            className={`anim-pop-in text-[11px] font-bold ${
                              markedStatus === 'present'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : markedStatus === 'excused'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {markedStatus === 'present'
                              ? '· تم الحضور'
                              : markedStatus === 'excused'
                              ? '· تم تسجيل الاعتذار'
                              : '· تم تسجيل الغياب'}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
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
                        <span>{member.group}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-teal-700 dark:text-teal-400 font-medium">
                          {extractMemberArea(member.address)}
                        </span>
                        {rec?.note && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-700 dark:text-sky-400 truncate max-w-xs">
                              ملاحظة: {rec.note}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 sm:flex sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
                      <button
                        type="button"
                        disabled={sessionLocked}
                        onClick={() => void handleMark(member, 'present')}
                        className={`btn-lift inline-flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap min-h-[42px] sm:min-h-[40px] ${
                          status === 'present'
                            ? 'bg-emerald-700 border-emerald-700 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-400'
                        } ${markedStatus === 'present' ? 'anim-status-present' : ''} disabled:opacity-50`}
                      >
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 ${
                            markedStatus === 'present' ? 'anim-pop-in' : ''
                          }`}
                        />
                        <span>حاضر</span>
                      </button>

                      <button
                        type="button"
                        disabled={sessionLocked}
                        onClick={() => void handleMark(member, 'excused')}
                        className={`btn-lift inline-flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap min-h-[42px] sm:min-h-[40px] ${
                          status === 'excused'
                            ? 'bg-amber-600 border-amber-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-400'
                        } ${markedStatus === 'excused' ? 'anim-status-excused' : ''} disabled:opacity-50`}
                      >
                        <Clock
                          className={`w-3.5 h-3.5 shrink-0 ${
                            markedStatus === 'excused' ? 'anim-pop-in' : ''
                          }`}
                        />
                        <span>معتذر</span>
                      </button>

                      <button
                        type="button"
                        disabled={sessionLocked}
                        onClick={() => void handleMark(member, 'absent')}
                        className={`btn-lift inline-flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer whitespace-nowrap min-h-[42px] sm:min-h-[40px] ${
                          status === 'absent'
                            ? 'bg-red-600 border-red-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-red-400 hover:text-red-700 dark:hover:text-red-400'
                        } ${markedStatus === 'absent' ? 'anim-status-absent' : ''} disabled:opacity-50`}
                      >
                        <X
                          className={`w-3.5 h-3.5 shrink-0 ${
                            markedStatus === 'absent' ? 'anim-pop-in' : ''
                          }`}
                        />
                        <span>غائب</span>
                      </button>

                      <button
                        type="button"
                        disabled={sessionLocked}
                        onClick={() =>
                          setNoteTarget({
                            member,
                            status: status || 'excused',
                            note: rec?.note || '',
                          })
                        }
                        title="اكتب ملاحظة"
                        className="btn-lift inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50 min-h-[42px] sm:min-h-[40px]"
                      >
                        <MessageSquarePlus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* New Session Modal */}
      {showNewSessionModal && (
        <div className="anim-backdrop-in fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="anim-modal-in bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                اعمل اجتماع جديد
              </h3>
              <button
                type="button"
                onClick={() => setShowNewSessionModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateSession(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  اسم الاجتماع *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  تاريخ الاجتماع *
                </label>
                <input
                  type="date"
                  required
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  مين اللي بيتكلم / أبونا؟
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={newSpeaker}
                  onChange={(e) => setNewSpeaker(e.target.value)}
                  placeholder="مثلاً: أبونا يوحنا"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  موضوع الاجتماع
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="عنوان الكلمة أو درس الكتاب..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات زيادة
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewSessionModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={creatingSession}
                  className="btn-lift px-5 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] disabled:opacity-60 cursor-pointer"
                >
                  {creatingSession ? 'بنعمله...' : 'احفظ وابدأ التسجيل'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attendance Note Modal */}
      {noteTarget && (
        <div className="anim-backdrop-in fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="anim-modal-in bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              ملاحظة على حضور: {noteTarget.member.fullName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              اكتب سبب الغياب أو الاعتذار أو أي ملاحظة تفيد الخدام.
            </p>
            <textarea
              rows={3}
              maxLength={300}
              value={noteTarget.note}
              onChange={(e) =>
                setNoteTarget((prev) => (prev ? { ...prev, note: e.target.value } : null))
              }
              placeholder="مثلاً: مسافر مع أهله / عنده امتحان..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 mb-4"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  const targetName = noteTarget.member.fullName;
                  await handleMark(noteTarget.member, noteTarget.status, noteTarget.note);
                  setNoteTarget(null);
                  showToast({
                    kind: 'success',
                    title: 'تم حفظ الملاحظة',
                    subtitle: targetName,
                  });
                }}
                className="btn-lift px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white text-xs font-semibold cursor-pointer"
              >
                احفظ الملاحظة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
