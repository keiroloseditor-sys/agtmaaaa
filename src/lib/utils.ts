import {
  AttendanceRecord,
  MeetingSession,
  MemberStats,
  SessionAnalytics,
  YouthMember,
} from '../types';

export const CHURCH_AREAS = [
  'منطقة التقسيم والكنيسة',
  'منطقة الملكة',
  'منطقة عبد العال 1 و2',
  'منطقة أبو زيد',
  'خارج المناطق دي',
] as const;

export type ChurchArea = (typeof CHURCH_AREAS)[number];

export function extractMemberArea(address?: string | null): ChurchArea {
  const text = (address || '').trim();
  if (!text) return 'خارج المناطق دي';
  if (
    text.startsWith('منطقة التقسيم والكنيسة') ||
    text.includes('التقسيم') ||
    text.includes('الكنيسة')
  ) {
    return 'منطقة التقسيم والكنيسة';
  }
  if (text.startsWith('منطقة الملكة') || text.includes('الملكة')) {
    return 'منطقة الملكة';
  }
  if (
    text.startsWith('منطقة عبد العال 1 و2') ||
    text.includes('عبد العال') ||
    text.includes('عبدالعال')
  ) {
    return 'منطقة عبد العال 1 و2';
  }
  if (
    text.startsWith('منطقة أبو زيد') ||
    text.includes('أبو زيد') ||
    text.includes('ابو زيد')
  ) {
    return 'منطقة أبو زيد';
  }
  return 'خارج المناطق دي';
}

export function extractAddressDetails(address?: string | null): string {
  const text = (address || '').trim();
  if (!text) return '';
  for (const area of CHURCH_AREAS) {
    if (text === area) return '';
    if (text.startsWith(`${area} — `)) return text.slice(area.length + 3).trim();
    if (text.startsWith(`${area} - `)) return text.slice(area.length + 3).trim();
  }
  return text;
}

export function composeMemberAddress(area: ChurchArea, details?: string): string {
  const cleanDetails = (details || '').trim();
  if (!cleanDetails || cleanDetails === area) {
    return area;
  }
  return `${area} — ${cleanDetails}`.slice(0, 160);
}

function pureJsSha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return H.map((val) => val.toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return pureJsSha256Hex(input);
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
