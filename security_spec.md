# Firestore Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Identity Integrity**: A public player profile `/users/{userId}` can only be created or modified by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **PII Isolation**: User email addresses are stored exclusively inside `/users/{userId}/private/info` and are strictly unreadable and un-listable by any user other than `request.auth.uid == userId`.
3. **Leaderboard Ownership & Monotonic Best Score**: A ranking record `/rankings/{entryId}` must have deterministic ID `{gameId}_{userId}`, reference an existing `/users/{userId}` profile, belong to `request.auth.uid`, and never allow lowering an existing best score (`incoming().score >= existing().score`).
4. **Server Timestamp Enforcement**: `createdAt` and `updatedAt` must strictly equal `request.time` on create/update, and `createdAt` is immutable on updates.
5. **No Shadow Fields / No Blanket Queries**: Every write strictly enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update; every `list` rule evaluates `resource.data.isPublic == true` without relying on client filtering.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Creation**: Unauthenticated client writes to `/users/attacker1`.
2. **Unverified Email Spoof**: Signed-in user with `email_verified: false` attempts write to `/users/{uid}` or `/rankings/{gameId}_{uid}`.
3. **UID Spoofing on Profile**: Authenticated user `u1` creates `/users/u1` with `uid: "u2"`.
4. **Shadow Field Injection on Profile**: Verified user `u1` creates `/users/u1` including ghost field `isAdmin: true` or `role: "admin"`.
5. **PII Cross-User Read**: Authenticated user `u2` calls `get` on `/users/u1/private/info`.
6. **PII Blanket List**: Authenticated user `u2` calls `list` on `/users/u1/private`.
7. **Ranking ID Poisoning**: Verified user `u1` creates `/rankings/fake-id-123` not matching `{gameId}_{uid}` or exceeding 128 chars.
8. **Orphan Ranking Entry**: Verified user `u1` attempts to create `/rankings/block-drop_u1` before `/users/u1` exists.
9. **Score Downgrade / Tamper by Another User**: Verified user `u2` updates `/rankings/block-drop_u1` to modify score or nickname.
10. **Client Timestamp Forgery**: Verified user `u1` sends a custom past `createdAt` / `updatedAt` timestamp instead of `serverTimestamp()`.
11. **Oversized String DoS**: Verified user `u1` sends a 500-character `nickname` exceeding the 24-character limit.
12. **Blanket List Without Public Filter**: Unauthenticated or signed-in client queries `/rankings` without `where('isPublic', '==', true)`.
