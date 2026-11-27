# Divtara Firestore Security Specification

## Data Invariants
1. A user document at `users/{uid}` can only be created, read, updated, or deleted by the authenticated owner (`request.auth.uid == uid`), with `guide` custom-claim read access (`get`/`list`) and `admin` custom-claim full access.
2. Every `users/{uid}` document must include explicit DPDP consent (`isOver18 == true`, `acceptedDataUse == true`, server timestamp `acceptedAt == request.time` on creation) and immutable `uid`, `createdAt`, and `consent` fields.
3. No shadow or privilege-escalation fields (e.g., `role`, `isAdmin`, `guide`) may ever be written to `users/{uid}`.
4. `users/{uid}/consentLogs/{logId}` requires an existing parent `users/{uid}` document, is append-only (`update: false`), and can be deleted only by the owner (for DPDP "Delete my data") or an admin.
5. `cities/{cityId}` is readable by signed-in users for place-of-birth autocomplete and writable only by admins.
6. All string fields, arrays, numbers, and document IDs enforce strict type, range, and `.size()` limits to prevent resource exhaustion.

## The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/u1`.
2. **Cross-user PII read**: User `u2` calls `get` on `/users/u1`.
3. **Cross-user collection scrape**: Regular user `u1` calls `list` on `/users`.
4. **Identity spoofing on create**: User `u1` writes `/users/u1` with `{ uid: "u2", ... }`.
5. **Shadow/privilege field injection**: User `u1` creates or updates `/users/u1` with `{ role: "admin" }` or `{ isGuide: true }`.
6. **Under-18 consent bypass**: User `u1` creates `/users/u1` with `{ consent: { isOver18: false, acceptedDataUse: true, ... } }`.
7. **Client-forged timestamp**: User `u1` creates `/users/u1` with a backdated `createdAt` or `consent.acceptedAt != request.time`.
8. **Immutable consent tampering**: User `u1` updates `/users/u1` trying to alter `consent` or `createdAt`.
9. **Value poisoning on note/name**: User `u1` updates `/users/u1` with `note` > 90 characters or invalid `timeConfidence: "maybe"`.
10. **Orphaned consent log**: User `u1` creates `/users/u1/consentLogs/log1` when `/users/u1` does not exist.
11. **Consent log mutation**: User `u1` updates an existing `/users/u1/consentLogs/log1`.
12. **Unauthorized cities write**: Non-admin user `u1` attempts to create or overwrite `/cities/bengaluru`.
