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

The merged audit branch aligned the two newest historical filenames. The follow-up branch `audit/migration-reconstruction-20261213` now aligns 87 additional local migration filenames to their unique remote versions; each rename reuses the original SQL blob, so no migration SQL changed. Full mapping and unresolved records are documented in `docs/AREA_MIGRATION_RECONCILIATION.md`.

Read-only schema inspection confirms the fair-entry tables/functions and configured tier values are present. It also confirms the owner-recovery table/function and auth trigger are present. The owner recovery row is unconsumed and has a future expiry; no recovery secret or hash is recorded here.

Do not repair the remaining unmatched history by guesswork. The unresolved entries include historical squashes/renames, baseline migrations and a duplicate version, not just missing SQL. Before any repair, recover the original migration contents or reconstruct authoritative schema effects, preserve a database backup/restore point, and verify the exact local-vs-remote migration list.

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


## Follow-up migration and privacy work — 13 December 2026

- 87 timestamp-only migration filename mismatches have been aligned on `audit/migration-reconstruction-20261213`; SQL contents were not changed.
- Three historical local-only files have live schema effects, but their exact history mapping remains unresolved. Three feature migrations are confirmed absent from production. Eight historical sources have now been restored to their recorded remote versions.
- Two independent privacy SQL patches are staged under `supabase/patches/` and guarded by `tests/area-privacy-contract.test.mjs`. They are not migration files and have not been applied.
- The event patch keeps standalone events and events in open/approval communities public, permits event creators to read their own events, and restricts invite-only community events and their RSVP aggregates to members.
- Supabase CLI was unavailable, so canonical migration filenames were not generated. Do not copy these patches into production directly; generate separate migrations with `supabase migration new`, test on an isolated database, then request explicit production approval.


## Additional migration evidence

The remaining eight unmatched remote records comprise seven initial schema/security migrations and one admin-metric correction. The Chronicle consequence-chain source has been recovered and restored locally. The grade-notification and admin-posting-bypass sources were reconstructed from retained DDL query text and restored locally. The later admin-metric correction remains unresolved; no remote history repair was performed.


## Recovered migration sources — 13 December 2026

- Split the combined owner badge/report source into the two remote-recorded migrations for the owner helper and admin report links.
- Aligned the achievement milestone view and financial engine index sources to their recorded remote migration versions.
- Reconstructed the grade-promotion notification and admin-posting-bypass migration sources from retained PostgreSQL statement history.
- These files are historical recovery only. They were not applied to production. The later admin behaviour-metric correction remains unresolved because retained query text contains a candidate function body that differs from the current live definition.


The current live `get_area_admin_overview()` definition was matched to the recovered `20261208215118_add_area_behaviour_metrics_to_admin_overview.sql`. The later `20261208215151_correct_multi_participant_thread_metric` record remains unresolved because a different candidate function body is retained in query statistics but is not the live definition.


### Privacy patch refinement

The event-read policy deliberately mirrors the existing community-post access contract: standalone events and events in `open` or `approval` communities remain publicly discoverable; only `invite_only` community events require membership (with an explicit creator exception). The RSVP-count RPC applies the identical rule. This avoids over-restricting open communities while closing the invite-only metadata leak. Live production policies and the event-count function were inspected read-only; no production change was made.


### Isolated RLS integration matrix prepared

Added `supabase/tests/area_privacy_rls.sql`, which must only be run on a disposable Supabase preview branch after both privacy patches are applied. It creates fixture identities and records in one transaction and rolls them back. Assertions cover anonymous visitors, invite-only community members, non-members, and event creators; they also verify that open-community events remain public, invite-only reaction/repost metadata follows parent-post visibility, RSVP rows remain owner-only, and aggregate RSVP counts follow event visibility. The script has not been run yet because no preview branch has been created.


The Chronicle consequence-chain migration source was reconstructed from retained PostgreSQL DDL query text. Its self-referencing follow-up column/index and owner-only follow-up RPC are present live. The recovered RPC body matches the live function after PostgreSQL normalizes default-argument casts and schema qualification.


The Chronicle consequence-chain migration was reconstructed as the eighth restored historical source. The latest repository count is 161 local migration files against 164 remote records, with eight remote-only records and six local-only files.


### Independent release regression scripts

- `supabase/tests/area_privacy_rls.sql` tests social metadata and event/RSVP privacy with anon, member, non-member, and event creator roles. It is rollback-only and must run on a disposable preview branch after the two privacy patches are applied.
- `supabase/tests/area_street_reliability.sql` tests atomic poll publication, rejection without partial post creation, reply idempotency/reused-key rejection, and the authenticated entry-resume RPC. It is also rollback-only and must run after the three local-only feature migrations are applied to that preview branch.
- Poll publishing is now separated from social metadata privacy in the local migration source. Social privacy is staged independently in `supabase/patches/area_private_social_reads.sql`; event privacy remains in `area_private_event_reads.sql`.
