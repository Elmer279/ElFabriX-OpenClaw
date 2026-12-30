// Static contract checks documenting expected Firestore rule outcomes for the
// 12 Dirty Dozen payloads in security_spec.md.
// Run with a Firebase emulator suite if installed locally:
//   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'unauthenticated-read-write', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'unverified-email-access', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'cross-user-read-list', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'owner-spoofing-on-create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'shadow-field-on-create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'plaintext-password-on-create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'inconsistent-password-flag', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'unsafe-url-scheme', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'spoofed-createdAt-timestamp', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'immutable-field-update', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'oversized-or-invalid-field-update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'invalid-document-id', expected: 'PERMISSION_DENIED' },
] as const;
