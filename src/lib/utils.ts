import {
  AttendanceRecord,
  MeetingSession,
  MemberStats,
  SessionAnalytics,
  YouthMember,
} from '../types';

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatArabicDate(dateStr: string): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function getDaysUntilBirthday(birthDate: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [, month, day] = birthDate.split('-').map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let nextBirthday = new Date(now.getFullYear(), month - 1, day);
  if (nextBirthday < today) {
    nextBirthday = new Date(now.getFullYear() + 1, month - 1, day);
  }
  const diffMs = nextBirthday.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function normalizeEgyptianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) {
    return `2${digits}`;
  }
  if (digits.startsWith('20')) {
    return digits;
  }
  return digits;
}

export function buildWhatsappLink(phone: string, message: string): string | null {
  const normalized = normalizeEgyptianPhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function formatWhatsappMessage(template: string, memberName: string, meetingName: string): string {
  const firstName = memberName.trim().split(/\s+/)[0] || memberName;
  return template
    .replace(/\{name\}/g, firstName)
    .replace(/\{fullname\}/g, memberName)
    .replace(/\{meeting\}/g, meetingName);
}

export function generateMemberCode(existingCodes: string[]): string {
  let maxNum = 100;
  for (const code of existingCodes) {
    const match = code.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `YM-${maxNum + 1}`;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function computeMemberStats(
  members: YouthMember[],
  sessions: MeetingSession[],
  attendance: AttendanceRecord[],
  absenceThreshold: number
): MemberStats[] {
  const sortedSessions = [...sessions].sort((a, b) => b.date.localeCompare(a.date));
  const recordMap = new Map<string, AttendanceRecord>();
  for (const rec of attendance) {
    recordMap.set(`${rec.sessionId}_${rec.memberId}`, rec);
  }

  return members.map((member) => {
    let presentCount = 0;
    let absentCount = 0;
    let excusedCount = 0;
    let totalSessionsTracked = 0;
    let consecutiveAbsences = 0;
    let streakBroken = false;
    let lastPresentDate: string | null = null;

    for (const session of sortedSessions) {
      const rec = recordMap.get(`${session.id}_${member.id}`);
      if (!rec) continue;
      totalSessionsTracked += 1;
      if (rec.status === 'present') {
        presentCount += 1;
        if (!lastPresentDate) lastPresentDate = session.date;
        streakBroken = true;
      } else if (rec.status === 'excused') {
        excusedCount += 1;
        streakBroken = true;
      } else if (rec.status === 'absent') {
        absentCount += 1;
        if (!streakBroken) {
          consecutiveAbsences += 1;
        }
      }
    }

    const attendanceRate =
      totalSessionsTracked > 0 ? Math.round((presentCount / totalSessionsTracked) * 100) : 0;

    return {
      member,
      totalSessionsTracked,
      presentCount,
      absentCount,
      excusedCount,
      attendanceRate,
      consecutiveAbsences,
      lastPresentDate,
      needsFollowUp: member.active && consecutiveAbsences >= absenceThreshold,
    };
  });
}

export function computeSessionAnalytics(
  sessions: MeetingSession[],
  members: YouthMember[],
  attendance: AttendanceRecord[]
): SessionAnalytics[] {
  const activeCount = members.filter((m) => m.active).length;
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));

  return sorted.map((session) => {
    const recs = attendance.filter((r) => r.sessionId === session.id);
    let present = 0;
    let absent = 0;
    let excused = 0;
    let malePresent = 0;
    let femalePresent = 0;

    for (const r of recs) {
      if (r.status === 'present') {
        present += 1;
        if (r.memberGender === 'male') malePresent += 1;
        else femalePresent += 1;
      } else if (r.status === 'absent') {
        absent += 1;
      } else if (r.status === 'excused') {
        excused += 1;
      }
    }

    const totalMarked = present + absent + excused;
    const denominator = Math.max(activeCount, totalMarked, 1);
    const unmarked = Math.max(0, activeCount - totalMarked);
    const rate = totalMarked > 0 ? Math.round((present / denominator) * 100) : 0;

    return {
      session,
      present,
      absent,
      excused,
      unmarked,
      malePresent,
      femalePresent,
      rate,
    };
  });
}
