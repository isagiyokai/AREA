# AREA action-state contract

AREA actions are domain transitions, not generic button clicks. Shared interaction code standardizes mechanics while each domain retains its own language, permissions, confirmation steps and consequences.

## State model

Each action key moves through idle, pending, success or error. Pending means a request has started and must not be duplicated locally. Success is recorded only after the authoritative operation is confirmed. Error means the operation failed or its outcome could not be confirmed.

A keyed registry is used when a component can perform several independent actions at once. The same key cannot be started twice concurrently; different keys may proceed independently. This avoids a single busy string being overwritten by an unrelated request.

## Rules

1. A caller must check the boolean returned by begin before making the request.
2. Success is recorded only after the server/database operation is confirmed.
3. Raw provider, database, SQL, policy and stack messages are never citizen-facing copy.
4. Every failure has action-specific safe fallback text.
5. A user-cancelled share sheet returns the action to idle; it is not reported as success.
6. Mutually exclusive transitions for one domain entity share one key; independent entities may proceed concurrently.
7. If a write is confirmed but a subsequent read/refresh fails, preserve the confirmed success and explain how to refresh. Do not downgrade a committed action to a failed write.
8. UI locks are not authorization or idempotency: the database/RPC remains authoritative, and duplicate financial/social effects require server-side constraints or request IDs.
9. Paid Gbas Gbos escalation reconciles an uncertain response against an accepted escalation-request row for the same challenge, requester and intensity. Never infer payment solely from the challenge's current intensity.
10. Wallet gifts reuse a stable request ID for the same payload across retries, reloads and tabs. The private ledger binds that ID to normalized details and enforces one transaction per sender/request ID; a mismatched payload is rejected.
11. Market purchases/equipment reconcile authoritative inventory after an uncertain RPC response. A failed refresh never converts a confirmed purchase into a failed purchase.
12. The registry's latest feedback uses an accessible live region; high-density lists also use per-key pending state to disable only the affected action.
13. Domain-specific confirmations remain intact: releasing a territory member, closing a Wolves matter, cancelling an event, sending AC and publishing a Chronicle recap are not interchangeable actions.

## Coverage

The registry is adopted for event creation/sharing/RSVP/Chronicle recaps, territory transitions, Wolves, Street polls/reactions/reposts/bookmarks/sharing/replies, post/poll composer, community reports, Commons chat, wallet gifts/top-ups and Market purchase/equipment actions. Challenge invitation/resolution/escalation now share one per-challenge transition key and PR #69 is production READY. Single-action helpers remain suitable for follow, membership, event-host controls and Gbas Gbos argument creation. Reply creation retains its server request-ID idempotency contract. Wallet gifts use server-enforced idempotency; the legacy transfer_ac RPC is compatibility-only.
