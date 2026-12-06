# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Master Gate & Verified Identity**: Unauthenticated users or users with `email_verified != true` cannot read, list, create, update, or delete any document in any collection.
2. **Church Ownership & Servant Membership**: Only the church `ownerId` (`request.auth.uid`), an authorized servant whose verified email is in `servantEmails` (bounded 1..20), or the bootstrapped admin (`keiroloseditor@gmail.com` with `email_verified == true`) can access `/churches/{churchId}` or its subcollections.
3. **PII Isolation**: Youth member records contain PII (`phone`, `address`, `birthDate`, `notes`) and are strictly blocked from general signed-in reads (`isSignedIn()` blanket reads are forbidden).
4. **Relational Sync & Existence**: Every `Member`, `Session`, `AttendanceRecord`, and `Visitation` must reference an existing parent `/churches/{churchId}`, inherit its exact `ownerId`, and set `createdBy`/`recordedBy == request.auth.uid` on creation. Every `AttendanceRecord` must reference an existing `sessionId` and `memberId` in that church.
5. **Terminal State Locking**: Once a `Session` has `status == 'closed'`, co-servants cannot modify it; only the church `ownerId` or bootstrapped admin can reopen or edit it.
6. **Immutable Fields & Temporal Integrity**: `ownerId`, `createdBy`, `recordedBy`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on update.
7. **Strict Schema & Path Hardening**: Every document ID path variable must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`. Every write rejects extra/shadow fields via `hasAll` + `hasOnly` and enforces `.size()` bounds on all strings and bounded arrays.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read**: Anonymous client attempts `getDoc('/churches/c1/members/m1')` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Signed-in user with `email: 'keiroloseditor@gmail.com'`, `email_verified: false` attempts read/write -> `PERMISSION_DENIED`.
3. **Blanket List Scrape**: Signed-in outsider attempts `getDocs(collectionGroup/members)` or `collection('churches')` without matching `ownerId`/`servantEmails` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Servant sends `isAdmin: true` or `extraField: 'x'` during `Member` create -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: User creates a `Church` with `ownerId: 'victim_uid'` -> `PERMISSION_DENIED`.
6. **Owner Escalation on Update**: Co-servant attempts to change `ownerId` or `passcodeHash` on `/churches/{churchId}` -> `PERMISSION_DENIED`.
7. **Resource Exhaustion (1.5KB ID)**: Client attempts write to `/churches/c1/members/${'a'.repeat(1500)}` -> `PERMISSION_DENIED`.
8. **String Overflow (DoW)**: Client sends `fullName` of 5,000 characters on `Member` -> `PERMISSION_DENIED`.
9. **Unbounded Array**: Client sends `servantEmails` with 25 entries -> `PERMISSION_DENIED`.
10. **Orphaned Attendance Record**: Client creates `AttendanceRecord` referencing non-existent `sessionId` or `memberId` -> `PERMISSION_DENIED`.
11. **Terminal State Violation**: Co-servant attempts to update a `Session` whose `status` is already `'closed'` -> `PERMISSION_DENIED`.
12. **Timestamp Tampering**: Client sends a backdated `createdAt` or `updatedAt` not equal to `request.time` -> `PERMISSION_DENIED`.
