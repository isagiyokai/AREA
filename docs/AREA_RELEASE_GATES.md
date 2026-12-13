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


## Production migration and privacy audit — 13 December 2026

### Migration history reconciliation (read-only)

A comparison of the live `supabase_migrations.schema_migrations` records with the audit-branch migration filenames found:
- 164 remote migration records and 156 local SQL migration files.
- 148 remote records have one local file with the same normalized migration name, but the timestamps often differ.
- 16 remote records have no same-name local file.
- 9 local files have no same-name remote record. This includes the staged entry-resume, Street poll/privacy, and reply-idempotency migrations, as well as older naming differences.
- `area_fair_entry_roll_and_slums_encounters` appears twice remotely: versions `20261212140821` and `20261212180021`.

The branch now aligns the two latest historical filenames with their verified remote timestamps:
- `20261212140821_area_fair_entry_roll_and_slums_encounters.sql`
- `20261212141009_area_admin_owner_recovery_after_citizen_reset.sql`

Read-only schema inspection confirms the fair-entry tables/functions and configured tier values are present. It also confirms the owner-recovery table/function and auth trigger are present. The owner recovery row is unconsumed and has a future expiry; no recovery secret or hash is recorded here.

Do not bulk-rename the remaining migrations or repair remote history by guesswork. The unmatched entries include possible historical squashes/renames, not just missing SQL. Before any repair, reconstruct a one-to-one mapping from migration contents to live schema effects, preserve a database backup/restore point, and verify the exact local-vs-remote migration list.

### Production privacy findings

- `post_reactions` SELECT policy `Post reactions are publicly readable` currently has `USING (true)`.
- `post_reposts` SELECT policy `Post reposts are public` currently has `USING (true)`.
- `area_events` SELECT policy `AREA events are public` currently has `USING (true)`, even though events may reference a community.
- `get_area_event_counts()` is a public-executable `SECURITY DEFINER` function that aggregates RSVP counts across every event, bypassing the caller's row-level access to RSVP records.

The first two policies are a confirmed mismatch with private-post visibility and must be corrected. Event visibility needs to inherit the parent community's access mode; the event-count RPC must return counts only for events visible to the caller. Add regression cases for anonymous users, non-members, ordinary members, and invite-only community members before release.

### Security advisor interpretation

The current Supabase security checks report:
- No critical security findings.
- Six anon-executable `SECURITY DEFINER` functions.
- 88 authenticated-executable `SECURITY DEFINER` functions.
- No performance findings at warning severity.

Do not blanket-revoke these functions: several are deliberate public aggregate/status endpoints or authenticated transactional RPCs. Review each function's data exposure and authorization boundary. The public event-count RPC is a concrete item requiring a visibility fix. Private-schema tables with RLS enabled and no policies are intentional where all client grants are revoked; confirm grants as well as policies when reviewing them.

### Pending database migrations

The audit branch contains:
- `20261212161200_area_entry_resume_state.sql` — not recorded as applied remotely; `get_area_entry_state()` is absent in production.
- `20261212190000_area_street_atomic_polls_and_private_social_reads.sql` — not recorded as applied remotely; `publish_area_poll()` is absent in production.
- `20261212200000_area_reply_idempotency.sql` — not recorded as applied remotely; `create_area_reply()` and `replies.client_request_id` are absent in production.

Do not apply these until the history map is complete. Prefer separating the private-read policy correction from the new poll RPC so the privacy fix can be released and verified independently.

### Required next sequence

1. Finish migration mapping and identify the exact duplicate history record to retire; no history repair has been performed.
2. Prepare a standalone privacy migration for reactions/reposts and a separately reviewed event-visibility correction.
3. Test RLS and RPC visibility with authenticated and anonymous sessions on an isolated database. No Supabase branch has been created because development branches can incur usage charges.
4. Run contract tests, typecheck, production build, preview smoke tests, and Supabase security checks.
5. Only then request explicit approval for production migration application and release.


### Additional function review

The warning-level security lint groups 88 authenticated-executable `SECURITY DEFINER` functions. A source scan found 72 that reference `auth.uid()` and 16 that do not. The 16 were inspected:
- 11 administrative RPCs delegate their authorization check to `public.is_area_admin()`.
- `is_area_admin()` checks the caller's `auth.uid()` against the private admin table, and is not executable by `anon`.
- The remaining five are public-facing aggregate/status or waitlist endpoints. Four are read endpoints; `submit_area_waitlist()` is the intended anonymous write endpoint.

This is not evidence that all 88 functions are vulnerable, and it is not a reason to remove SECURITY DEFINER wholesale. The public event-count endpoint is the exception identified for correction because its query bypasses the RSVP table's own-user SELECT policy and currently has no event-visibility filter.
