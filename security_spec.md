# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Master Gate & Verified Identity**: Unauthenticated users or users with `email_verified != true` cannot read, list, create, update, or delete any document in any collection.
2. **Closed Workspace Gate**: Only the bootstrapped admin (`keiroloseditor@gmail.com`) may create a `/churches/{churchId}` workspace. Arbitrary Google accounts cannot create or enter workspaces.
3. **Church Ownership, Revocable Membership & Lockdown**: Only the church `ownerId` (`request.auth.uid`), an authorized servant whose verified email is in `servantEmails` (bounded 1..20), or the bootstrapped admin can access `/churches/{churchId}` or its subcollections. Removing a servant from `servantEmails` or activating `lockdownMode` synchronously revokes all read/write access at the database level.
4. **Controlled Invite Links**: Invites under `/churches/{churchId}/invites/{inviteId}` can only be created/listed/paused/deleted by the church owner. A non-member can only `get` a specific active, un-expired, un-exhausted invite matching their email (if email-locked) and can redeem it ONLY via an atomic batch that increments `usedCount`, records `lastClaimedBy`, and appends only their own verified email to `servantEmails`.
5. **Access Requests Isolation**: Users requesting access under `/churches/{churchId}/accessRequests/{requestId}` can only create/read their own `request.auth.uid` document with `status == 'pending'`; only the church owner can list requests or approve/reject them.
6. **PII Isolation & Relational Integrity**: Youth member records (`members`) contain PII (`phone`, `address`, `birthDate`, `notes`) and require `isParentChurchServant(churchId)`. All writes enforce strict `hasAll` + `hasOnly`, immutable ownership/timestamps, `.size()` bounds, and path ID validation.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read**: Anonymous client attempts `getDoc('/churches/c1/members/m1')` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Signed-in user with `email: 'keiroloseditor@gmail.com'`, `email_verified: false` attempts read/write -> `PERMISSION_DENIED`.
3. **Unauthorized Workspace Creation**: Random Google user attempts `setDoc('/churches/church_rogue', ...)` -> `PERMISSION_DENIED`.
4. **Blanket List Scrape**: Signed-in outsider attempts `getDocs` on `churches`, `members`, `invites`, or `accessRequests` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Servant sends `isAdmin: true` or `extraField: 'x'` during `Member` create -> `PERMISSION_DENIED`.
6. **Exhausted / Revoked Invite Replay**: Attacker attempts to redeem an invite with `active: false` or `usedCount >= maxUses` or wrong `allowedEmail` -> `PERMISSION_DENIED`.
7. **Non-Atomic Invite Bypass**: Attacker attempts to add their email to `church.servantEmails` without incrementing `invites/{inviteId}.usedCount` in the same batch (`getAfter` failure) -> `PERMISSION_DENIED`.
8. **Lockdown Mode Bypass**: Non-owner servant attempts read/write on `members` or `attendance` while `church.lockdownMode == true` -> `PERMISSION_DENIED`.
9. **Co-Servant Security Tampering**: Non-owner servant attempts to modify `controlKeyHash`, `requireControlKey`, `lockdownMode`, `securityEpoch`, `passcodeHash`, or `servantEmails` -> `PERMISSION_DENIED`.
10. **Path Variable Poisoning (>128 chars)**: Client attempts write to `/churches/c1/members/${'a'.repeat(1500)}` -> `PERMISSION_DENIED`.
11. **Access Request Privilege Escalation**: Requester attempts to create `/accessRequests/{uid}` with `status: 'approved'` or read another user's request -> `PERMISSION_DENIED`.
12. **Client Timestamp Tampering**: Client sends a backdated `createdAt` or `updatedAt` not equal to `request.time` -> `PERMISSION_DENIED`.
