# Connected Accounts Security Specification

## Data Invariants
1. Every document in `/users/{userId}/connectedAccounts/{accountId}` belongs exclusively to the authenticated, email-verified user whose `request.auth.uid == userId` and `ownerId == userId`.
2. Raw plaintext passwords are never stored in Firestore, never written to source code or config files, and never returned in UI displays; only a salted PBKDF2-SHA256 hash (`pbkdf2-sha256$<32-hex-salt>$<64-hex-hash>`) is accepted when `hasPassword == true`, and `passwordHash` must be `""` when `hasPassword == false`.
3. `url` must be either empty (`""`) or an `http://` / `https://` URL up to 300 characters (`javascript:` and `data:` schemes are rejected).
4. `ownerId` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. No shadow/unknown fields are allowed on create or update.
6. Document IDs (`userId`, `accountId`) must match `^[a-zA-Z0-9_-]+$` and be at most 128 characters.

## Dirty Dozen Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated read/write**: `auth = null` attempting `get`, `list`, `create`, `update`, or `delete` on `/users/u1/connectedAccounts/acc1`.
2. **Unverified email write/read**: `auth = { uid: "u1", token: { email_verified: false } }` attempting `create` or `get`.
3. **Cross-user access**: `auth = { uid: "u2", token: { email_verified: true } }` reading or listing `/users/u1/connectedAccounts`.
4. **Owner spoofing on create**: `u1` creating `/users/u1/connectedAccounts/acc1` with `ownerId: "u2"`.
5. **Shadow / ghost field on create**: `u1` creating with an extra field `isAdmin: true`.
6. **Raw plaintext password on create**: `u1` creating with `hasPassword: true, passwordHash: "my-plain-password"`.
7. **Inconsistent password flag**: `u1` creating with `hasPassword: false, passwordHash: "pbkdf2-sha256$..."` (non-empty hash when flag is false).
8. **Unsafe URL scheme**: `u1` creating with `url: "javascript:alert(1)"`.
9. **Spoofed timestamp**: `u1` creating with a client-supplied past/future `createdAt` instead of `request.time`.
10. **Immutable field tampering on update**: `u1` updating `ownerId` or `createdAt` on an existing document.
11. **Oversized/invalid field poisoning on update**: `u1` updating `status: "Arbitrary"` or `name: "a".repeat(500)`.
12. **ID poisoning**: `u1` targeting an invalid document ID containing `$` or exceeding 128 characters.
