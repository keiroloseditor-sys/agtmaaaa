import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  Plus,
  PlusSquare,
  Save,
  Share2,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { useActionToast } from './ActionToast';
import { sha256Hex } from '../lib/utils';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  updateChurchSettings,
} from '../services/churchService';
import {
  AttendanceRecord,
  Church,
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
    church.ownerId === user.uid || user.email === BOOTSTRAPPED_ADMIN_EMAIL;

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

  const [newServantEmail, setNewServantEmail] = useState('');
  const [savingServants, setSavingServants] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl = `${window.location.origin}${window.location.pathname}?church=${church.id}`;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast({
        kind: 'success',
        title: 'تم نسخ لينك اللوحة',
        subtitle: 'ابعته للخدام عشان يدخلوا معاك',
      });
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback ignored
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
      });
      showToast({
        kind: 'absent',
        title: 'تم سحب صلاحية الخادم',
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
      {/* Share Servant Dashboard Link */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#1B5EA8] rounded-2xl p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#1B5EA8] dark:text-sky-400" />
              <span>لينك لوحة الخدام</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              ابعت اللينك ده للخدام اللي معاك في الخدمة عشان يفتحوا نفس الداشبورد بباسورد الدخول.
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
          {shareUrl}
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
          ضيف إيميل الجيميل بتاع الخدام اللي معاك عشان يقدروا يفتحوا نفس الداشبورد ويسجلوا الحضور معاك من اللينك.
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
                    · أمين الخدمة (صاحب الحساب)
                  </span>
                )}
              </div>
              {isOwner && email !== church.ownerEmail && (
                <button
                  type="button"
                  disabled={savingServants}
                  onClick={() => void handleRemoveServantEmail(email)}
                  className="btn-lift text-red-600 dark:text-red-400 hover:text-red-700 cursor-pointer shrink-0 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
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
