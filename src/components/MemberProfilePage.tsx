import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  Check,
  Edit3,
  HeartHandshake,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useActionToast } from './ActionToast';
import {
  buildWhatsappLink,
  CHURCH_AREAS,
  ChurchArea,
  composeMemberAddress,
  computeMemberStats,
  extractAddressDetails,
  extractMemberArea,
  formatArabicDate,
  formatWhatsappMessage,
  getDaysUntilBirthday,
} from '../lib/utils';
import { deleteMember, updateMember } from '../services/churchService';
import {
  AttendanceRecord,
  Church,
  Gender,
  MeetingSession,
  VisitationLog,
  YouthMember,
} from '../types';

interface MemberProfilePageProps {
  church: Church;
  member: YouthMember;
  members: YouthMember[];
  sessions: MeetingSession[];
  attendance: AttendanceRecord[];
  visitations: VisitationLog[];
  onBack: () => void;
  onQuickVisitation: (member: YouthMember) => void;
}

const DeterministicCodeBadgeSvg: React.FC<{ code: string }> = ({ code }) => {
  const grid = useMemo(() => {
    const cells: boolean[] = [];
    let hash = 2166136261;
    for (let i = 0; i < code.length; i++) {
      hash ^= code.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const isCorner =
          (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
        if (isCorner) {
          const border =
            r === 0 || r === 2 || r === 6 || r === 8 || c === 0 || c === 2 || c === 6 || c === 8;
          const center = (r === 1 && c === 1) || (r === 1 && c === 7) || (r === 7 && c === 1);
          cells.push(border || center);
        } else {
          const bit = ((hash >> ((r * 9 + c) % 31)) ^ (r * 3 + c)) & 1;
          cells.push(bit === 1);
        }
      }
    }
    return cells;
  }, [code]);

  return (
    <svg
      viewBox="0 0 90 90"
      className="w-24 h-24 bg-white p-1.5 rounded-lg border border-slate-200 shrink-0"
    >
      {grid.map((on, i) => {
        const r = Math.floor(i / 9);
        const c = i % 9;
        return on ? (
          <rect
            key={i}
            x={c * 10}
            y={r * 10}
            width={9.2}
            height={9.2}
            rx={1.5}
            fill="#0f172a"
          />
        ) : null;
      })}
    </svg>
  );
};

function formatDaySlashMonth(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const day = Number(parts[2]);
  const month = Number(parts[1]);
  if (!day || !month) return dateStr;
  return `${day}/${month}`;
}

export const MemberProfilePage: React.FC<MemberProfilePageProps> = ({
  church,
  member,
  members,
  sessions,
  attendance,
  visitations,
  onBack,
  onQuickVisitation,
}) => {
  const { showToast } = useActionToast();

  const visibleGroups = useMemo(() => {
    const cleaned = church.groups.filter((g) => g !== 'ولاد وبنات');
    return cleaned.length > 0 ? cleaned : ['جامعيين', 'خريجين'];
  }, [church.groups]);

  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [fullName, setFullName] = useState(member.fullName);
  const [gender, setGender] = useState<Gender>(member.gender);
  const [isDeacon, setIsDeacon] = useState(member.gender === 'male' ? Boolean(member.isDeacon) : false);
  const [memberCode, setMemberCode] = useState(member.memberCode);
  const [phone, setPhone] = useState(member.phone);
  const [birthDate, setBirthDate] = useState(member.birthDate);
  const [group, setGroup] = useState(member.group);
  const [area, setArea] = useState<ChurchArea>(extractMemberArea(member.address));
  const [addressDetails, setAddressDetails] = useState(extractAddressDetails(member.address));
  const [confessionFather, setConfessionFather] = useState(member.confessionFather);
  const [assignedServant, setAssignedServant] = useState(member.assignedServant);
  const [notes, setNotes] = useState(member.notes);
  const [active, setActive] = useState(member.active);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const memberStat = useMemo(() => {
    const stats = computeMemberStats(
      members,
      sessions,
      attendance,
      church.absenceAlertThreshold
    );
    return stats.find((s) => s.member.id === member.id) || null;
  }, [members, sessions, attendance, church.absenceAlertThreshold, member.id]);

  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => b.date.localeCompare(a.date)),
    [sessions]
  );

  const memberAttendanceBySession = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendance) {
      if (r.memberId === member.id) {
        map.set(r.sessionId, r);
      }
    }
    return map;
  }, [attendance, member.id]);

  const memberVisitations = useMemo(
    () =>
      visitations
        .filter((v) => v.memberId === member.id)
        .sort((a, b) => b.visitDate.localeCompare(a.visitDate)),
    [visitations, member.id]
  );

  const memberArea = extractMemberArea(member.address);
  const memberAddressExtra = extractAddressDetails(member.address);
  const daysToBirthday = getDaysUntilBirthday(member.birthDate);
  const waUrl = buildWhatsappLink(
    member.phone,
    formatWhatsappMessage(church.whatsappTemplate, member.fullName, church.meetingName)
  );

  const openEditModal = () => {
    setFullName(member.fullName);
    setGender(member.gender);
    setIsDeacon(member.gender === 'male' ? Boolean(member.isDeacon) : false);
    setMemberCode(member.memberCode);
    setPhone(member.phone);
    setBirthDate(member.birthDate);
    setGroup(member.group === 'ولاد وبنات' ? visibleGroups[0] || 'جامعيين' : member.group);
    setArea(extractMemberArea(member.address));
    setAddressDetails(extractAddressDetails(member.address));
    setConfessionFather(member.confessionFather);
    setAssignedServant(member.assignedServant);
    setNotes(member.notes);
    setActive(member.active);
    setFormError('');
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setFormError('لو سمحت اكتب الاسم بالكامل (حرفين على الأقل).');
      return;
    }
    if (!/^[a-zA-Z0-9_\-]{2,24}$/.test(memberCode.trim())) {
      setFormError('الكود لازم يكون حروف إنجليزي وأرقام بس (زي YM-101).');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await updateMember(church, member.id, {
        fullName,
        gender,
        memberCode,
        phone,
        birthDate,
        group: group || visibleGroups[0] || 'جامعيين',
        address: composeMemberAddress(area, addressDetails),
        confessionFather,
        assignedServant,
        notes,
        active,
        isDeacon: gender === 'male' ? isDeacon : false,
      });
      showToast({
        kind: 'success',
        title: 'تم تحديث ملف العضو',
        subtitle: fullName.trim(),
      });
      setEditOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'معرفناش نحفظ التعديلات');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteMember(church, member.id);
      showToast({
        kind: 'absent',
        title: 'تم مسح العضو',
        subtitle: member.fullName,
      });
      onBack();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 lg:space-y-6">
      {/* Top Profile Header Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#1B5EA8] rounded-2xl p-4 sm:p-6 shadow-xs space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="btn-lift inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع للقائمة</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {member.phone && (
              <a
                href={`tel:${member.phone}`}
                className="btn-lift inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>اتصال</span>
              </a>
            )}
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-lift inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>واتساب</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => onQuickVisitation(member)}
              className="btn-lift inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#081C38] hover:bg-[#112F5A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <HeartHandshake className="w-3.5 h-3.5 text-sky-300" />
              <span>سجّل افتقاد</span>
            </button>
            <button
              type="button"
              onClick={openEditModal}
              className="btn-lift inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1B5EA8] hover:bg-[#164E8D] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>تعديل البيانات</span>
            </button>
          </div>
        </div>

        {/* Identity Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#081C38] dark:text-white">
                {member.fullName}
              </h2>
              <span className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-slate-400">
                {member.memberCode}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {member.gender === 'male' ? 'ولد (شاب)' : 'بنت'}
              </span>
              {member.gender === 'male' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      member.isDeacon
                        ? 'font-semibold text-[#1B5EA8] dark:text-sky-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {member.isDeacon ? 'شماس' : 'مش شماس'}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{member.group}</span>
              <span aria-hidden="true">·</span>
              <span className="text-teal-700 dark:text-teal-400 font-medium">
                {memberArea}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  !member.active
                    ? 'text-slate-500 dark:text-slate-400'
                    : memberStat?.needsFollowUp
                    ? 'text-red-600 dark:text-red-400 font-semibold'
                    : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                }
              >
                {!member.active
                  ? 'غير نشط حالياً'
                  : memberStat?.needsFollowUp
                  ? `محتاج افتقاد (${memberStat.consecutiveAbsences} غياب متتالي)`
                  : 'منتظم في الاجتماع'}
              </span>
            </div>
          </div>

          {/* 4 Inline KPI Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0 tabular-nums">
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">نسبة الحضور</div>
              <div className="font-display text-lg font-bold text-[#081C38] dark:text-white mt-0.5">
                {memberStat?.totalSessionsTracked ? `${memberStat.attendanceRate}%` : '—'}
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">مرات الحضور</div>
              <div className="font-display text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                {memberStat?.presentCount ?? 0}
                <span className="text-xs font-normal text-slate-400 mr-1">
                  /{memberStat?.totalSessionsTracked ?? 0}
                </span>
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">الغياب / اعتذار</div>
              <div className="font-display text-lg font-bold text-red-600 dark:text-red-400 mt-0.5">
                {memberStat?.absentCount ?? 0}
                <span className="text-xs font-normal text-amber-600 dark:text-amber-400 mr-1">
                  · {memberStat?.excusedCount ?? 0}
                </span>
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">سجل الافتقاد</div>
              <div className="font-display text-lg font-bold text-[#1B5EA8] dark:text-sky-400 mt-0.5">
                {memberVisitations.length}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6 items-start">
        {/* Right Column (RTL Start): Complete Personal & Church Details + QR Card */}
        <div className="lg:col-span-5 space-y-4 sm:space-y-5">
          {/* Complete Info Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400" />
                <span>البيانات الكاملة</span>
              </h3>
              <button
                type="button"
                onClick={openEditModal}
                className="no-print text-xs font-semibold text-[#1B5EA8] dark:text-sky-400 hover:underline cursor-pointer"
              >
                تعديل
              </button>
            </div>

            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">رقم الموبايل / الواتساب</dt>
                <dd className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {member.phone || '—'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">المرحلة / الأسرة</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">{member.group}</dd>
              </div>
              {member.gender === 'male' && (
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">الرتبة الكنسية</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {member.isDeacon ? 'شماس' : 'مش شماس'}
                  </dd>
                </div>
              )}
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-teal-600" />
                  <span>المنطقة</span>
                </dt>
                <dd className="font-semibold text-teal-700 dark:text-teal-400">{memberArea}</dd>
              </div>
              <div className="py-2.5 flex items-start justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400 shrink-0">تفاصيل العنوان</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100 text-left">
                  {memberAddressExtra || '—'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>تاريخ الميلاد</span>
                </dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {member.birthDate ? formatArabicDate(member.birthDate) : '—'}
                  {daysToBirthday !== null && daysToBirthday <= 30 && (
                    <span className="text-xs text-amber-600 dark:text-amber-400 mr-1.5">
                      ({daysToBirthday === 0 ? 'عيد ميلاده النهارده!' : `باقي ${daysToBirthday} يوم`})
                    </span>
                  )}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">أب الاعتراف</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {member.confessionFather || '—'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">الخادم المسؤول</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {member.assignedServant || '—'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">آخر حضور</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {memberStat?.lastPresentDate ? formatArabicDate(memberStat.lastPresentDate) : 'لسه'}
                </dd>
              </div>
            </dl>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                ملاحظات للخدام
              </div>
              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {member.notes || 'لا توجد ملاحظات مسجلة.'}
              </p>
            </div>
          </section>

          {/* Printable Membership QR Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col-reverse sm:flex-row items-center sm:justify-between text-center sm:text-right gap-4">
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-medium text-sky-800 dark:text-sky-400">
                  {church.churchName}
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {member.fullName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {church.meetingName} · {member.group}
                </div>
                <div className="font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200 pt-1">
                  كود الحضور: {member.memberCode}
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-lift no-print mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B5EA8] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>اطبع الكارت / الملف</span>
                </button>
              </div>
              <DeterministicCodeBadgeSvg code={member.memberCode} />
            </div>
          </section>

          {/* Delete Member Safe Action */}
          <section className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>مسح العضو من القائمة</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-red-700 dark:text-red-300">
                  متأكد إنك عايز تمسح {member.fullName}؟
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                  >
                    {deleting ? 'بنمَسح...' : 'أيوه، امسح'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Left Column (RTL End): Complete Attendance History & Visitation History */}
        <div className="lg:col-span-7 space-y-4 sm:space-y-5">
          {/* Complete Attendance History */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-[#0D9488]" />
                <span>سجل الحضور والغياب الكامل ({sortedSessions.length} اجتماع)</span>
              </h3>
            </div>

            {sortedSessions.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                لسه مفيش اجتماعات متسجلة.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
                {sortedSessions.map((s) => {
                  const rec = memberAttendanceBySession.get(s.id);
                  return (
                    <div
                      key={s.id}
                      className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-[#081C38] dark:text-sky-300">
                            {formatDaySlashMonth(s.date)}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {formatArabicDate(s.date)}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {s.title}
                          </span>
                        </div>
                        {(s.speaker || s.topic || rec?.note) && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                            {s.speaker && <span>{s.speaker}</span>}
                            {s.speaker && s.topic && <span aria-hidden="true">·</span>}
                            {s.topic && <span>{s.topic}</span>}
                            {rec?.note && (
                              <span className="text-sky-700 dark:text-sky-400">
                                · ملاحظة: {rec.note}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 whitespace-nowrap ${
                          rec?.status === 'present'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : rec?.status === 'excused'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : rec?.status === 'absent'
                            ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {rec?.status === 'present'
                          ? 'حاضر'
                          : rec?.status === 'excused'
                          ? 'معتذر'
                          : rec?.status === 'absent'
                          ? 'غائب'
                          : 'متسجلش'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Complete Visitation History */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400" />
                <span>سجل الافتقاد والمتابعة ({memberVisitations.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => onQuickVisitation(member)}
                className="no-print text-xs font-semibold text-[#1B5EA8] dark:text-sky-400 hover:underline cursor-pointer"
              >
                + سجّل افتقاد جديد
              </button>
            </div>

            {memberVisitations.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                لسه مسجلناش افتقاد لـ {member.fullName} قبل كده.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {memberVisitations.map((v) => (
                  <div key={v.id} className="p-4 sm:px-5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300 tabular-nums">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatArabicDate(v.visitDate)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>الخادم: {v.servantName}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {v.type === 'call'
                            ? 'مكالمة'
                            : v.type === 'visit'
                            ? 'زيارة'
                            : v.type === 'whatsapp'
                            ? 'واتساب'
                            : 'صلاة'}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          v.outcome === 'resolved' || v.outcome === 'reached'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : v.outcome === 'needs_followup'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {v.outcome === 'reached'
                          ? 'اطمنا عليه'
                          : v.outcome === 'needs_followup'
                          ? 'محتاج متابعة'
                          : v.outcome === 'no_answer'
                          ? 'مردش'
                          : 'رجع الاجتماع'}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {v.notes || '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Edit Modal directly from Profile Page */}
      {editOpen && (
        <div className="anim-backdrop-in fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="anim-modal-in bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 my-8 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                تعديل ملف: {member.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
              {formError && (
                <div className="anim-shake p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الاسم بالكامل *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ولد ولا بنت؟ *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGender('male')}
                      className={`btn-lift py-2 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                        gender === 'male'
                          ? 'bg-[#1B5EA8] border-[#1B5EA8] text-white shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {gender === 'male' && <Check className="w-3.5 h-3.5" />}
                      <span>ولد (شاب)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGender('female');
                        setIsDeacon(false);
                      }}
                      className={`btn-lift py-2 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                        gender === 'female'
                          ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {gender === 'female' && <Check className="w-3.5 h-3.5" />}
                      <span>بنت</span>
                    </button>
                  </div>
                </div>

                {gender === 'male' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      شماس ولا لأ؟
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setIsDeacon(true)}
                        className={`btn-lift py-2 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                          isDeacon
                            ? 'bg-[#081C38] border-[#081C38] text-white shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isDeacon && <Check className="w-3.5 h-3.5" />}
                        <span>شماس</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsDeacon(false)}
                        className={`btn-lift py-2 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                          !isDeacon
                            ? 'bg-slate-700 border-slate-700 text-white shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {!isDeacon && <Check className="w-3.5 h-3.5" />}
                        <span>مش شماس</span>
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    كود العضوية *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={memberCode}
                    onChange={(e) => setMemberCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الأسرة / المرحلة
                  </label>
                  <select
                    value={group}
                    onChange={(e) => setGroup(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {visibleGroups.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    رقم الموبايل / الواتساب
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ الميلاد
                  </label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    أب الاعتراف
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={confessionFather}
                    onChange={(e) => setConfessionFather(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الخادم المسؤول عنه
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={assignedServant}
                    onChange={(e) => setAssignedServant(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    المنطقة *
                  </label>
                  <select
                    value={area}
                    onChange={(e) => setArea(e.target.value as ChurchArea)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {CHURCH_AREAS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    تفاصيل العنوان (اختياري)
                  </label>
                  <input
                    type="text"
                    maxLength={110}
                    value={addressDetails}
                    onChange={(e) => setAddressDetails(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ملاحظات للخدام
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center gap-2">
                  <input
                    id="profile-member-active"
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <label
                    htmlFor="profile-member-active"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    موجود ومكمل معانا في الاجتماع حالياً
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-lift inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1B5EA8] hover:bg-[#164E8D] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{saving ? 'بنحفظ...' : 'احفظ التعديلات'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
