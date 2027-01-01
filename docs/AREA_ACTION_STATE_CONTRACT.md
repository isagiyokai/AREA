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
6. For writes that may have committed before a timeout, reconcile authoritative state before inviting a retry.
7. The registry's latest feedback uses an accessible live region; high-density lists also use per-key pending state to disable only the affected action.
8. Domain-specific confirmations remain intact: releasing a territory member, closing a Wolves matter, cancelling an event and publishing a Chronicle recap are not interchangeable actions.

## Coverage

The registry is adopted for event RSVPs, Commons sharing, Chronicle recaps, territory management and Wolves case actions. Single-action helpers remain suitable for follow, membership, event-host controls and Gbas Gbos argument creation. Street poll voting retains its separate optimistic update and database-confirmed count contract.
