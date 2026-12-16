# Security Specification — VTS Bóveda Firestore Rules

## 1. Data Invariants
1. Every `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
2. Every `ArchiveEntry` document at `/users/{userId}/archives/{archiveId}` belongs exclusively to its parent `/users/{userId}` document (`exists(/databases/$(database)/documents/users/$(userId))`) and `ownerId == request.auth.uid`.
3. Client writes cannot spoof `createdAt` or `updatedAt` (strictly enforced via `request.time`), inject shadow fields, exceed field length limits, or alter immutable `uid` / `ownerId` / `id` / `createdAt`.
4. Unverified email sessions (`email_verified == false`) cannot write or read private Firestore records.

## 2. The Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/users/u1/archives/a1` -> `PERMISSION_DENIED`.
2. Cross-user read on `/users/u2/archives/a1` while signed in as `u1` -> `PERMISSION_DENIED`.
3. Unverified email write (`email_verified: false`) on `/users/u1` -> `PERMISSION_DENIED`.
4. Shadow field injection (`isAdmin: true`) during `UserProfile` creation -> `PERMISSION_DENIED`.
5. Identity spoofing (`ownerId: "u2"`) inside `/users/u1/archives/a1` -> `PERMISSION_DENIED`.
6. Timestamp backdating (`createdAt` != `request.time`) -> `PERMISSION_DENIED`.
7. Oversized ID injection (`archiveId` > 128 chars or invalid chars) -> `PERMISSION_DENIED`.
8. Oversized string injection (`title` > 240 chars or `summary` > 1200 chars) -> `PERMISSION_DENIED`.
9. Unbounded tags array (`tags.size() > 10`) -> `PERMISSION_DENIED`.
10. Orphaned archive creation when `/users/u1` parent doc does not exist -> `PERMISSION_DENIED`.
11. Immutable field mutation (`ownerId` or `createdAt` changed on update) -> `PERMISSION_DENIED`.
12. Invalid `obfuscationMode` enum (`"rootkit"`) -> `PERMISSION_DENIED`.
