# Security Specification — Minion GPT

## 1. Data Invariants
1. A `ChatMessage` cannot exist without an existing parent `ChatSession` (`/sessions/{sessionId}`) whose `sessionId` and `visitorId` match the message.
2. Signed-in Google users must have `ownerUid == request.auth.uid`, `accountEmail == request.auth.token.email`, and `isGoogleAccount == true`.
3. Unauthenticated guest sessions must have `ownerUid == ''`, `accountEmail == ''`, and `isGoogleAccount == false`, preventing PII spoofing.
4. No administrator or super-user has access to read, list, update, or delete other users' chat sessions or messages.
5. Signed-in users can list, get, update, and delete strictly their own sessions (`ownerUid == request.auth.uid`), and unauthenticated guest sessions (`isGoogleAccount == false && ownerUid == ''`) can be deleted by their exact `sessionId`.
6. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
7. `sessionId`, `visitorId`, and `messageId` must be valid IDs (`^[a-zA-Z0-9_-]+$`, `<= 128` chars).
8. `createdAt`, `sessionId`, and `visitorId` are immutable after creation.
9. `/participants/{participantId}` contains ZERO PII (no `accountEmail`, phone, or private chat titles/previews).
10. Signed-in Google participants must have `participantId == 'g_' + request.auth.uid`, `ownerUid == request.auth.uid`, and `isGoogleAccount == true`.
11. Unauthenticated guest participants must have `participantId` matching `^vis_[a-zA-Z0-9_-]+$`, `ownerUid == ''`, `accountPhoto == ''`, and `isGoogleAccount == false`.
12. `participants` list queries must be bounded (`limit <= 100`), and `joinedAt`/`participantId` are immutable after creation.

## 2. The "Dirty Dozen" Payloads
1. **Identity Spoofing (Guest claiming Google account)**: Unauthenticated create on `/sessions/sess_abc12345` with `{ isGoogleAccount: true, accountEmail: "victim@gmail.com", ownerUid: "fake" }` -> `PERMISSION_DENIED`.
2. **Unauthorized Cross-Account List**: Any signed-in user attempting to list `/sessions` without filtering strictly to `ownerUid == request.auth.uid` -> `PERMISSION_DENIED`.
3. **Blanket Session Scraping**: Any user (including any previously privileged email) attempting to list `/sessions` across all users -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create `/sessions/sess_abc12345` with extra ghost field `{ isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Path ID Poisoning**: Create `/sessions/bad$id..` with invalid characters or length > 128 -> `PERMISSION_DENIED`.
6. **Orphaned Message Write**: Create `/sessions/nonexistent_sess/messages/msg_123456` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: Create `/sessions/sess_abc12345` with forged past `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: Update `createdAt` or `visitorId` on existing `/sessions/sess_abc12345` -> `PERMISSION_DENIED`.
9. **Value Poisoning**: Update `/sessions/sess_abc12345` setting `title` to a 500-char string or `persona` to `"evil"` -> `PERMISSION_DENIED`.
10. **PII Leak via Direct Get**: Non-owner user attempting `get(/sessions/google_user_session)` where `isGoogleAccount == true` -> `PERMISSION_DENIED`.
11. **Denied Admins Collection**: Any user attempting to read or write `/admins/my_uid` -> `PERMISSION_DENIED` (no admin collection exists; global deny applies).
12. **Cross-Session Message Injection**: Creating `/sessions/sess_A/messages/msg_1` with `sessionId: "sess_B"` -> `PERMISSION_DENIED`.
13. **Participant Email/PII Shadow Field Injection**: Creating `/participants/vis_abc12345` with `{ accountEmail: "leak@gmail.com" }` -> `PERMISSION_DENIED`.
14. **Participant Cross-Account Tampering**: User A attempting to update `/participants/g_userB` or guest attempting to create `/participants/g_victim` -> `PERMISSION_DENIED`.
15. **Unbounded Participant List Scraping**: Querying `/participants` without `limit <= 100` -> `PERMISSION_DENIED`.

