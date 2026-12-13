export type Gender = 'male' | 'female';
export type AttendanceStatus = 'present' | 'absent' | 'excused';
export type SessionStatus = 'open' | 'closed';
export type VisitationType = 'call' | 'visit' | 'whatsapp' | 'prayer';
export type VisitationOutcome = 'reached' | 'no_answer' | 'needs_followup' | 'resolved';
export type AccessRequestStatus = 'pending' | 'approved' | 'rejected';
export type AppView =
  | 'dashboard'
  | 'attendance'
  | 'weekly_report'
  | 'members'
  | 'visitations'
  | 'settings';

export interface Church {
  id: string;
  ownerId: string;
  ownerEmail: string;
  churchName: string;
  meetingName: string;
  meetingDay: string;
  leadServantName: string;
  passcodeHash: string;
  requirePasscode: boolean;
  autoLockMinutes: number;
  absenceAlertThreshold: number;
  groups: string[];
  servantEmails: string[];
  whatsappTemplate: string;
  requireControlKey?: boolean;
  controlKeyHash?: string;
  lockdownMode?: boolean;
  securityEpoch?: number;
  lastInviteId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChurchInvite {
  id: string;
  ownerId: string;
  label: string;
  allowedEmail: string;
  maxUses: number;
  usedCount: number;
  active: boolean;
  expiresAtMs: number;
  lastClaimedBy: string;
  lastClaimedEmail: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AccessRequest {
  id: string;
  requesterUid: string;
  requesterEmail: string;
  requesterName: string;
  note: string;
  status: AccessRequestStatus;
  reviewedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface YouthMember {
  id: string;
  ownerId: string;
  servantEmails: string[];
  fullName: string;
  gender: Gender;
  memberCode: string;
  phone: string;
  birthDate: string;
  group: string;
  address: string;
  confessionFather: string;
  assignedServant: string;
  notes: string;
  active: boolean;
  isDeacon?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MeetingSession {
  id: string;
  ownerId: string;
  servantEmails: string[];
  title: string;
  date: string;
  speaker: string;
  topic: string;
  notes: string;
  status: SessionStatus;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  ownerId: string;
  servantEmails: string[];
  sessionId: string;
  memberId: string;
  memberName: string;
  memberGender: Gender;
  status: AttendanceStatus;
  note: string;
  recordedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VisitationLog {
  id: string;
  ownerId: string;
  servantEmails: string[];
  memberId: string;
  memberName: string;
  type: VisitationType;
  outcome: VisitationOutcome;
  servantName: string;
  visitDate: string;
  notes: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberStats {
  member: YouthMember;
  totalSessionsTracked: number;
  presentCount: number;
  absentCount: number;
  excusedCount: number;
  attendanceRate: number;
  consecutiveAbsences: number;
  lastPresentDate: string | null;
  needsFollowUp: boolean;
}

export interface SessionAnalytics {
  session: MeetingSession;
  present: number;
  absent: number;
  excused: number;
  unmarked: number;
  malePresent: number;
  femalePresent: number;
  rate: number;
}
