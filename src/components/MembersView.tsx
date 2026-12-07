import React, { useMemo, useState } from 'react';
import {
  Check,
  Database,
  Download,
  Edit3,
  FileText,
  Loader2,
  MapPin,
  MessageCircle,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useActionToast } from './ActionToast';
import {
  buildWhatsappLink,
  CHURCH_AREAS,
  ChurchArea,
  composeMemberAddress,
  computeMemberStats,
  exportToCsv,
  extractAddressDetails,
  extractMemberArea,
  formatWhatsappMessage,
  generateMemberCode,
} from '../lib/utils';
import { addMember, deleteMember, updateMember } from '../services/churchService';
import {
  AttendanceRecord,
  Church,
  Gender,
  MeetingSession,
  YouthMember,
} from '../types';

interface MembersViewProps {
  church: Church;
  members: YouthMember[];
  sessions: MeetingSession[];
  attendance: AttendanceRecord[];
  onOpenMemberProfile: (memberId: string) => void;
  onSeedSampleData: () => Promise<void>;
  seeding: boolean;
}

export const MembersView: React.FC<MembersViewProps> = ({
  church,
  members,
  sessions,
  attendance,
  onOpenMemberProfile,
  onSeedSampleData,
  seeding,
}) => {
  const { showToast } = useActionToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | Gender>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [areaFilter, setAreaFilter] = useState<'all' | ChurchArea>('all');
  const [healthFilter, setHealthFilter] = useState<'all' | 'active' | 'followup' | 'inactive'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<YouthMember | null>(null);
  const [justSavedCode, setJustSavedCode] = useState<string | null>(null);

  const visibleGroups = useMemo(() => {
    const cleaned = church.groups.filter((g) => g !== 'ولاد وبنات');
    return cleaned.length > 0 ? cleaned : ['جامعيين', 'خريجين'];
  }, [church.groups]);

  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [isDeacon, setIsDeacon] = useState(false);
  const [memberCode, setMemberCode] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [group, setGroup] = useState(visibleGroups[0] || 'جامعيين');
  const [area, setArea] = useState<ChurchArea>(CHURCH_AREAS[0]);
  const [addressDetails, setAddressDetails] = useState('');
  const [confessionFather, setConfessionFather] = useState('');
  const [assignedServant, setAssignedServant] = useState('');
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const memberStatsMap = useMemo(() => {
    const stats = computeMemberStats(
      members,
      sessions,
      attendance,
      church.absenceAlertThreshold
    );
    return new Map(stats.map((s) => [s.member.id, s]));
  }, [members, sessions, attendance, church.absenceAlertThreshold]);

  // Scoped counts for area filter tabs based on current gender filter
  const genderScopedMembers = useMemo(
    () =>
      members.filter((m) => (genderFilter === 'all' ? true : m.gender === genderFilter)),
    [members, genderFilter]
  );

  const areaCounts = useMemo(() => {
    const map = new Map<ChurchArea, number>();
    for (const a of CHURCH_AREAS) map.set(a, 0);
    for (const m of genderScopedMembers) {
      const a = extractMemberArea(m.address);
      map.set(a, (map.get(a) || 0) + 1);
    }
    return map;
  }, [genderScopedMembers]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (genderFilter !== 'all' && m.gender !== genderFilter) return false;
      if (groupFilter !== 'all' && m.group !== groupFilter) return false;
      if (areaFilter !== 'all' && extractMemberArea(m.address) !== areaFilter) return false;
      const stat = memberStatsMap.get(m.id);
      if (healthFilter === 'active' && !m.active) return false;
      if (healthFilter === 'inactive' && m.active) return false;
      if (healthFilter === 'followup' && !stat?.needsFollowUp) return false;
      if (q) {
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          m.phone.includes(q) ||
          m.address.toLowerCase().includes(q) ||
          (m.gender === 'male' && m.isDeacon && 'شماس'.includes(q))
        );
      }
      return true;
    });
  }, [members, genderFilter, groupFilter, areaFilter, healthFilter, searchQuery, memberStatsMap]);

  const openCreateModal = (presetGender: Gender = 'male') => {
    setEditingMember(null);
    setFullName('');
    setGender(presetGender);
    setIsDeacon(false);
    setMemberCode(generateMemberCode(members.map((m) => m.memberCode)));
    setPhone('');
    setBirthDate('');
    setGroup(visibleGroups[0] || 'جامعيين');
    setArea(CHURCH_AREAS[0]);
    setAddressDetails('');
    setConfessionFather('');
    setAssignedServant('');
    setNotes('');
    setActive(true);
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (m: YouthMember) => {
    setEditingMember(m);
    setFullName(m.fullName);
    setGender(m.gender);
    setIsDeacon(m.gender === 'male' ? Boolean(m.isDeacon) : false);
    setMemberCode(m.memberCode);
    setPhone(m.phone);
    setBirthDate(m.birthDate);
    setGroup(m.group === 'ولاد وبنات' ? visibleGroups[0] || 'جامعيين' : m.group);
    setArea(extractMemberArea(m.address));
    setAddressDetails(extractAddressDetails(m.address));
    setConfessionFather(m.confessionFather);
    setAssignedServant(m.assignedServant);
    setNotes(m.notes);
    setActive(m.active);
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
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
      const payload = {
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
      };
      if (editingMember) {
        await updateMember(church, editingMember.id, payload);
        showToast({
          kind: 'success',
          title: 'تم حفظ التعديلات',
          subtitle: `${fullName.trim()} · ${payload.group}`,
        });
      } else {
        await addMember(church, payload);
        showToast({
          kind: gender === 'male' ? 'add_male' : 'add_female',
          title: gender === 'male' ? 'تم إضافة ولد جديد' : 'تم إضافة بنت جديدة',
          subtitle: `${fullName.trim()} · ${payload.group}`,
        });
      }
      const savedCode = memberCode.trim().toUpperCase();
      setJustSavedCode(savedCode);
      window.setTimeout(() => {
        setJustSavedCode((prev) => (prev === savedCode ? null : prev));
      }, 2200);
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'معرفناش نحفظ البيانات');
      showToast({
        kind: 'error',
        title: 'حصلت مشكلة في الحفظ',
        subtitle: err instanceof Error ? err.message : 'جرب تاني لو سمحت',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'الكود',
      'الاسم بالكامل',
      'النوع',
      'شماس؟',
      'الأسرة',
      'المنطقة',
      'الموبايل',
      'تاريخ الميلاد',
      'العنوان',
      'أب الاعتراف',
      'الخادم المسؤول',
      'نسبة الحضور',
    ];
    const rows = filteredMembers.map((m) => {
      const stat = memberStatsMap.get(m.id);
      return [
        m.memberCode,
        m.fullName,
        m.gender === 'male' ? 'شاب' : 'بنت',
        m.gender === 'male' ? (m.isDeacon ? 'شماس' : 'لا') : '—',
        m.group,
        extractMemberArea(m.address),
        m.phone,
        m.birthDate,
        m.address,
        m.confessionFather,
        m.assignedServant,
        `${stat?.attendanceRate ?? 0}%`,
      ];
    });
    exportToCsv(`youth_directory_${getTodayIsoDate()}.csv`, headers, rows);
    showToast({
      kind: 'success',
      title: 'تم تنزيل شيت الشباب والبنات',
      subtitle: `${filteredMembers.length} اسم`,
    });
  };

  const boysCount = members.filter((m) => m.gender === 'male').length;
  const girlsCount = members.filter((m) => m.gender === 'female').length;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header Actions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#0284C7] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            قائمة الشباب والبنات ({members.length})
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            <span>{boysCount} شباب</span>
            <span aria-hidden="true">·</span>
            <span>{girlsCount} بنات</span>
            <span aria-hidden="true">·</span>
            <span>تعديل البيانات وكروت العضوية والافتقاد</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openCreateModal('male')}
            className="btn-lift group inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1B5EA8] text-white text-xs font-semibold hover:bg-[#164E8D] shadow-xs cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 transition-transform group-hover:scale-110" />
            <span>إضافة ولد</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal('female')}
            className="btn-lift group inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 shadow-xs cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 transition-transform group-hover:scale-110" />
            <span>إضافة بنت</span>
          </button>

          {members.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-lift inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>نزّل شيت Excel</span>
            </button>
          )}

          {members.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onSeedSampleData()}
              className="btn-lift inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{seeding ? 'بننزل البيانات...' : 'نزّل بيانات تجريبية'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters + Mobile Cards / Desktop Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="دوّر بالاسم أو الموبايل أو الكود..."
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>

            {/* Explicit Gender Filter: الكل / الأولاد بس / البنات بس */}
            <div className="w-full sm:w-auto grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  ['all', `الكل (${members.length})`],
                  ['male', `الأولاد بس (${boysCount})`],
                  ['female', `البنات بس (${girlsCount})`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setGenderFilter(val)}
                  className={`px-3 py-1.5 sm:py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center tabular-nums ${
                    genderFilter === val
                      ? val === 'male'
                        ? 'bg-[#1B5EA8] text-white shadow-xs'
                        : val === 'female'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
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
              className="flex-1 sm:flex-initial min-w-[135px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">كل المراحل</option>
              {visibleGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <select
              value={healthFilter}
              onChange={(e) =>
                setHealthFilter(e.target.value as 'all' | 'active' | 'followup' | 'inactive')
              }
              className="flex-1 sm:flex-initial min-w-[135px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">كل الحالات</option>
              <option value="active">موجودين بس</option>
              <option value="followup">محتاجين افتقاد</option>
              <option value="inactive">مسافر أو مش موجود حالياً</option>
            </select>
          </div>

          {/* Dedicated Area Filter Buttons ("على حسب المناطق") */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0 ml-1">
              <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>المناطق:</span>
            </span>
            <button
              type="button"
              onClick={() => setAreaFilter('all')}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                areaFilter === 'all'
                  ? 'bg-[#081C38] border-[#081C38] text-white'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#1B5EA8]'
              }`}
            >
              كل المناطق ({genderScopedMembers.length})
            </button>
            {CHURCH_AREAS.map((a) => {
              const count = areaCounts.get(a) || 0;
              const isActiveArea = areaFilter === a;
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAreaFilter((prev) => (prev === a ? 'all' : a))}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    isActiveArea
                      ? 'bg-[#0D9488] border-[#0D9488] text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#0D9488]'
                  }`}
                >
                  {a} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {filteredMembers.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500 dark:text-slate-400">
            {members.length === 0
              ? 'لسه مضفناش أي شاب أو بنت. دوس على "ضيف شاب / بنت" عشان تبدأ.'
              : 'مفيش حد مطابق للبحث ده دلوقتي.'}
          </div>
        ) : (
          <>
            {/* Mobile Card List (below md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMembers.map((member) => {
                const stat = memberStatsMap.get(member.id);
                const waUrl = buildWhatsappLink(
                  member.phone,
                  formatWhatsappMessage(
                    church.whatsappTemplate,
                    member.fullName,
                    church.meetingName
                  )
                );

                const isRecentlySaved =
                  justSavedCode !== null &&
                  member.memberCode.toUpperCase() === justSavedCode;

                return (
                  <div
                    key={member.id}
                    onClick={() => onOpenMemberProfile(member.id)}
                    className={`p-4 space-y-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer ${
                      isRecentlySaved ? 'anim-row-highlight anim-enter-scale' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                            {member.memberCode}
                          </span>
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {member.fullName}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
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
                          {member.assignedServant && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>خادمه: {member.assignedServant}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-xs shrink-0">
                        {!member.active ? (
                          <span className="text-slate-500 dark:text-slate-400">مش موجود</span>
                        ) : stat?.needsFollowUp ? (
                          <span className="text-red-600 dark:text-red-400 font-semibold">
                            افتقاد ({stat.consecutiveAbsences})
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            منتظم
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      <span className="font-mono-tabular">{member.phone || 'بدون موبايل'}</span>
                      <span>
                        الحضور:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {stat?.totalSessionsTracked ? `${stat.attendanceRate}%` : '—'}
                        </strong>
                        {stat && stat.totalSessionsTracked > 0 && (
                          <span className="text-slate-500 dark:text-slate-400 mr-1">
                            ({stat.presentCount}/{stat.totalSessionsTracked})
                          </span>
                        )}
                      </span>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenMemberProfile(member.id)}
                        className="btn-lift inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-h-[36px]"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>الملف الكامل</span>
                      </button>

                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-lift inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-medium text-emerald-700 dark:text-emerald-400 min-h-[36px]"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="btn-lift inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-h-[36px]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void deleteMember(church, member.id);
                          showToast({
                            kind: 'absent',
                            title: 'تم مسح العضو',
                            subtitle: member.fullName,
                          });
                        }}
                        title="مسح"
                        className="btn-lift mr-auto p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer min-h-[36px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tablet & Desktop Table (md and up) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">الكود</th>
                    <th className="py-3 px-4">الاسم بالكامل</th>
                    <th className="py-3 px-4">النوع · الأسرة</th>
                    <th className="py-3 px-4">الموبايل</th>
                    <th className="py-3 px-4">نسبة الحضور</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4 text-left">تعديل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredMembers.map((member) => {
                    const stat = memberStatsMap.get(member.id);
                    const waUrl = buildWhatsappLink(
                      member.phone,
                      formatWhatsappMessage(
                        church.whatsappTemplate,
                        member.fullName,
                        church.meetingName
                      )
                    );
                    const isRecentlySaved =
                      justSavedCode !== null &&
                      member.memberCode.toUpperCase() === justSavedCode;
                    return (
                      <tr
                        key={member.id}
                        onClick={() => onOpenMemberProfile(member.id)}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer ${
                          isRecentlySaved ? 'anim-row-highlight' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {member.memberCode}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {member.fullName}
                          </div>
                          {member.assignedServant && (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              خادمه: {member.assignedServant}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <div>
                            <span>{member.gender === 'male' ? 'شاب' : 'بنت'}</span>
                            {member.gender === 'male' && member.isDeacon && (
                              <>
                                <span className="mx-1.5 text-slate-400" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[#1B5EA8] dark:text-sky-400 font-semibold">
                                  شماس
                                </span>
                              </>
                            )}
                            <span className="mx-1.5 text-slate-400" aria-hidden="true">
                              ·
                            </span>
                            <span>{member.group}</span>
                          </div>
                          <div className="text-[11px] text-teal-700 dark:text-teal-400 mt-0.5">
                            {extractMemberArea(member.address)}
                          </div>
                        </td>
                        <td
                          className="py-3 px-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {member.phone || '—'}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-xs whitespace-nowrap">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {stat?.totalSessionsTracked ? `${stat.attendanceRate}%` : '—'}
                          </span>
                          {stat && stat.totalSessionsTracked > 0 && (
                            <span className="text-slate-500 dark:text-slate-400 mr-1.5">
                              ({stat.presentCount}/{stat.totalSessionsTracked})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          {!member.active ? (
                            <span className="text-slate-500 dark:text-slate-400">مش موجود حالياً</span>
                          ) : stat?.needsFollowUp ? (
                            <span className="text-red-600 dark:text-red-400 font-semibold">
                              محتاج افتقاد ({stat.consecutiveAbsences} غياب)
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              منتظم
                            </span>
                          )}
                        </td>
                        <td
                          className="py-3 px-4 text-left whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenMemberProfile(member.id)}
                              title="فتح الملف الكامل"
                              className="btn-lift inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#1B5EA8] dark:text-sky-400" />
                              <span>الملف</span>
                            </button>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="ابعتله واتساب"
                                className="btn-lift p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              title="تعديل"
                              className="btn-lift p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void deleteMember(church, member.id);
                                showToast({
                                  kind: 'absent',
                                  title: 'تم مسح العضو',
                                  subtitle: member.fullName,
                                });
                              }}
                              title="مسح"
                              className="btn-lift p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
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

      {/* Add / Edit Member Modal */}
      {formOpen && (
        <div className="anim-backdrop-in fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="anim-modal-in bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 my-8 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingMember
                  ? `تعديل بيانات: ${editingMember.fullName}`
                  : gender === 'male'
                  ? 'إضافة ولد جديد للاجتماع'
                  : 'إضافة بنت جديدة للاجتماع'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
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
                    placeholder="الاسم ثلاثي..."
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
                      {gender === 'male' && <Check className="w-3.5 h-3.5 anim-pop-in" />}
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
                      {gender === 'female' && <Check className="w-3.5 h-3.5 anim-pop-in" />}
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
                        {isDeacon && <Check className="w-3.5 h-3.5 anim-pop-in" />}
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
                        {!isDeacon && <Check className="w-3.5 h-3.5 anim-pop-in" />}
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
                    placeholder="012xxxxxxxx"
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
                    placeholder="اسم الشارع أو أقرب علامة..."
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
                    id="member-active"
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <label
                    htmlFor="member-active"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    موجود ومكمل معانا في الاجتماع حالياً
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`btn-lift inline-flex items-center gap-2 px-5 py-2 rounded-xl text-white text-xs font-semibold disabled:opacity-60 cursor-pointer ${
                    gender === 'female'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-[#1B5EA8] hover:bg-[#164E8D]'
                  }`}
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {saving
                      ? 'بنحفظ...'
                      : editingMember
                      ? 'احفظ التعديلات'
                      : gender === 'male'
                      ? 'تم · إضافة ولد'
                      : 'تم · إضافة بنت'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

function getTodayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}
