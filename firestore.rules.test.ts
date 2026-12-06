/**
 * Security Rules Test Suite for the Dirty Dozen Payloads
 * Intended for verification against Firestore Rules Emulator.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payloadSummary: string;
}

export const dirtyDozenCases: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read',
    collection: '/churches/c1/members/m1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'auth: null',
  },
  {
    id: 2,
    name: 'Unverified Email Spoof',
    collection: '/churches/c1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'email: keiroloseditor@gmail.com, email_verified: false',
  },
  {
    id: 3,
    name: 'Blanket List Scrape',
    collection: '/churches/c1/members',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'auth.uid != ownerId and email not in servantEmails',
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    collection: '/churches/c1/members/m1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ ...validMember, isAdmin: true }',
  },
  {
    id: 5,
    name: 'Identity Spoofing on Create',
    collection: '/churches/c1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ ...validChurch, ownerId: "other_uid" }',
  },
  {
    id: 6,
    name: 'Co-Servant Modifying Owner Security Settings',
    collection: '/churches/c1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'non-owner servant updates passcodeHash or ownerId',
  },
  {
    id: 7,
    name: 'Path Variable Poisoning (>128 chars)',
    collection: '/churches/c1/members/' + 'a'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'invalid document ID length',
  },
  {
    id: 8,
    name: 'String Size Exhaustion',
    collection: '/churches/c1/members/m1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'fullName length 5000 (>100 max)',
  },
  {
    id: 9,
    name: 'Unbounded Array Injection',
    collection: '/churches/c1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'servantEmails length 25 (>20 max)',
  },
  {
    id: 10,
    name: 'Orphaned Attendance Record',
    collection: '/churches/c1/attendance/s999_m999',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'sessionId or memberId does not exist in parent church',
  },
  {
    id: 11,
    name: 'Closed Session Mutation by Co-Servant',
    collection: '/churches/c1/sessions/s1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'existing.status == "closed" and caller is not owner/admin',
  },
  {
    id: 12,
    name: 'Client Timestamp Tampering',
    collection: '/churches/c1/visitations/v1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'createdAt != request.time',
  },
];
