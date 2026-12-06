import React, { useMemo, useState } from 'react';
import {
  HeartHandshake,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useActionToast } from './ActionToast';
import {
  buildWhatsappLink,
  computeMemberStats,
  formatArabicDate,
  formatWhatsappMessage,
} from '../lib/utils';
import { deleteVisitation } from '../services/churchService';
import {
  AttendanceRecord,
  Church,
  MeetingSession,
  VisitationLog,
  VisitationOutcome,
  VisitationType,
  YouthMember,
} from '../types';

interface VisitationViewProps {
  church: Church;
  members: YouthMember[];
  sessions: MeetingSession[];
  attendance: AttendanceRecord[];
  visitations: VisitationLog[];
  onOpenNewVisitation: (member?: YouthMember) => void;
}

const typeLabels: Record<VisitationType, string> = {
  call: 'مكالمة تليفون',
  visit: 'زيارة في البيت',
  whatsapp: 'رسالة واتساب',
  prayer: 'صلاة ومتابعة',
};

const outcomeLabels: Record<VisitationOutcome, string> = {
  reached: 'اطمنا عليه',
  no_answer: 'مردش / هنكلمه تاني',
  needs_followup: 'محتاج نسأل عليه تاني',
  resolved: 'الحمد لله رجع الاجتماع',
};

export const VisitationView: React.FC<VisitationViewProps> = ({
  church,
  members,
  sessions,
  attendance,
  visitations,
  onOpenNewVisitation,
}) => {
  const { showToast } = useActionToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | VisitationOutcome>('all');

  const followUpQueue = useMemo(() => {
    const stats = computeMemberStats(
      members,
      sessions,
      attendance,
      church.absenceAlertThreshold
    );
    return stats
      .filter((s) => s.needsFollowUp)
      .sort((a, b) => b.consecutiveAbsences - a.consecutiveAbsences);
  }, [members, sessions, attendance, church.absenceAlertThreshold]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visitations.filter((v) => {
      if (outcomeFilter !== 'all' && v.outcome !== outcomeFilter) return false;
      if (q) {
        return (
          v.memberName.toLowerCase().includes(q) ||
          v.servantName.toLowerCase().includes(q) ||
          v.notes.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [visitations, outcomeFilter, searchQuery]);

  return (
    <div className="space-y-4 sm:space-y-5 lg:space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#7C3AED] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            الافتقاد والسؤال على الشباب والبنات
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            شوف مين غاب وافتقده وسجّل المكالمات والزيارات عشان مفيش حد يتنسى
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenNewVisitation()}
          className="btn-lift w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>سجّل افتقاد جديد</span>
        </button>
      </div>

      {/* Follow-up Queue */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              ناس محتاجين افتقاد ({followUpQueue.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              أي حد بيغيب {church.absenceAlertThreshold} اجتماعات ورا بعض بيظهر هنا لوحده
            </p>
          </div>
        </div>

        {followUpQueue.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            مفيش حد غايب غياب متكرر دلوقتي.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {followUpQueue.map((stat, idx) => {
              const lastVisit = visitations.find((v) => v.memberId === stat.member.id);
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
                  style={{ animationDelay: `${Math.min(idx * 45, 360)}ms` }}
                  className="anim-enter-up p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {stat.member.fullName}
                      </span>
                      <span className="text-xs font-semibold text-red-600 dark:text-red-400 tabular-nums shrink-0">
                        غاب {stat.consecutiveAbsences} مرات
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
                      <span>{stat.member.group}</span>
                      {stat.member.assignedServant && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>خادمه: {stat.member.assignedServant}</span>
                        </>
                      )}
                      {lastVisit && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>آخر افتقاد: {formatArabicDate(lastVisit.visitDate)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    {stat.member.phone && (
                      <a
                        href={`tel:${stat.member.phone}`}
                        className="btn-lift flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px] sm:min-h-0"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>اتصل</span>
                      </a>
                    )}
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-lift flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300 min-h-[38px] sm:min-h-0"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>واتساب</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenNewVisitation(stat.member)}
                      className="btn-lift w-full sm:w-auto sm:mr-auto px-3 py-2 sm:py-1.5 rounded-lg bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] cursor-pointer text-center min-h-[38px] sm:min-h-0"
                    >
                      سجّل المتابعة
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Visitation History Log */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            سجل الزيارات والمكالمات ({filteredLogs.length})
          </h3>

          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="دوّر في سجل الافتقاد..."
                className="w-full pr-9 pl-3 py-2 sm:py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as 'all' | VisitationOutcome)}
              className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">كل النتائج</option>
              <option value="reached">اطمنا عليه</option>
              <option value="needs_followup">محتاج نسأل تاني</option>
              <option value="no_answer">مردش</option>
              <option value="resolved">رجع الاجتماع</option>
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            <HeartHandshake className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            مفيش سجلات افتقاد مطابقة للبحث ده دلوقتي.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {log.memberName}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">·</span>
                    <span className="text-xs font-medium text-sky-800 dark:text-sky-400">
                      {typeLabels[log.type]}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        log.outcome === 'resolved' || log.outcome === 'reached'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : log.outcome === 'needs_followup'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {outcomeLabels[log.outcome]}
                    </span>
                  </div>
                  {log.notes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {log.notes}
                    </p>
                  )}
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatArabicDate(log.visitDate)} · اللي سأل عليه: {log.servantName}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void deleteVisitation(church, log.id);
                    showToast({
                      kind: 'absent',
                      title: 'تم مسح سجل الافتقاد',
                      subtitle: log.memberName,
                    });
                  }}
                  title="امسح السجل"
                  className="btn-lift self-end sm:self-center p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
