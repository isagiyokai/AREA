# AREA regression checks

Run `npm run test:contracts` before every deployment. These dependency-free contract tests protect the most important database invariants while full browser and live-database integration coverage is being added.

## Required release gates

- [ ] Contract tests pass.
- [ ] Typecheck passes.
- [ ] Production build passes.
- [ ] Signup succeeds with a normal citizen username.
- [ ] Reserved owner signup succeeds only with valid proof; invalid proof never creates an auth user/profile/wallet/admin.
- [ ] Email confirmation works from a different browser/device.
- [ ] Refresh after awakening resumes at the ability reveal.
- [ ] Refresh after class roll resumes at the class reveal without another grant.
- [ ] Repeated roll returns the same class and does not add AC.
- [ ] Slums encounter reward is credited exactly once.
- [ ] No active territory does not strand a citizen.
- [ ] Waitlist race: capacity reached between preflight and auth insert is handled as waitlist, not generic failure.
- [ ] Existing citizen sessions and sign-in remain valid.
- [ ] Mobile smoke test at 360px width.

## Counterexample policy

For each critical RPC, test unauthenticated, wrong-owner, missing-row, duplicate, concurrent, stale-session, malformed-input and retry-after-timeout cases. Never infer end-to-end success from a green deployment alone.

## Street interaction regression gates

- [ ] Poll publish is one transaction: force a poll-options insert failure and confirm no orphan post or poll remains.
- [ ] Reject 1, 5, empty, overlong and case-insensitive duplicate poll options at the database boundary.
- [ ] Concurrent first votes for one citizen/poll produce one vote row; switching a vote updates that row.
- [ ] A non-member cannot read reactions or repost identities for an invite-only or hidden community post.
- [ ] A member can still read the same post's reactions and repost identities.
- [ ] Reopening a thread fetches newly added replies.
- [ ] Adding a post without changing the post-ID set does not re-fetch all interaction metadata.
- [ ] Entry resume reports the configured tier starting AC, including Lapo Senior Man, rather than a class-level estimate.

## Social interaction reliability and benchmark checks
- Standard interactions follow proven conventions: reactions toggle on/off; reposts share the original with attribution; bookmarks are private and retrievable; replies remain in thread context; polls keep one current choice per citizen.
- Reply retries reuse a stable per-draft request ID. A database uniqueness guarantee returns the original reply and prevents duplicate notification, mention, tag-sync, and progression trigger execution.
- Repeated taps while an action is in flight are ignored. Existing database unique keys remain the final duplicate guard for reposts and bookmarks.
- Do not invent new mental models for commodity interactions. Adopt familiar patterns and reserve differentiation for AREA's society, identity, class, governance, economy, reputation, and consequence mechanics.
