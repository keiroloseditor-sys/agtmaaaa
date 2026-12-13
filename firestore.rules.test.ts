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
    name: 'Unauthorized Workspace Creation',
    collection: '/churches/church_rogue',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'non-admin Google user attempts to create a church workspace',
  },
  {
    id: 4,
    name: 'Blanket List Scrape (Invites & Requests)',
    collection: '/churches/c1/invites',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'non-owner attempts to enumerate active invites or accessRequests',
  },
  {
    id: 5,
    name: 'Shadow Field Injection',
    collection: '/churches/c1/members/m1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ ...validMember, isAdmin: true }',
  },
  {
    id: 6,
    name: 'Exhausted or Email-Locked Invite Replay',
    collection: '/churches/c1/invites/inv1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'usedCount >= maxUses or active == false or allowedEmail mismatch',
  },
  {
    id: 7,
    name: 'Non-Atomic Invite Bypass',
    collection: '/churches/c1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'outsider adds own email to servantEmails without atomic invite increment',
  },
  {
    id: 8,
    name: 'Lockdown Mode Bypass',
    collection: '/churches/c1/members/m1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'non-owner servant reads subcollection while church.lockdownMode == true',
  },
  {
    id: 9,
    name: 'Co-Servant Modifying Security Settings',
    collection: '/churches/c1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'non-owner servant updates controlKeyHash, lockdownMode, securityEpoch, or passcodeHash',
  },
  {
    id: 10,
    name: 'Path Variable Poisoning (>128 chars)',
    collection: '/churches/c1/members/' + 'a'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'invalid document ID length',
  },
  {
    id: 11,
    name: 'Access Request Self-Approval',
    collection: '/churches/c1/accessRequests/u1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ requesterUid: "u1", status: "approved" }',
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
