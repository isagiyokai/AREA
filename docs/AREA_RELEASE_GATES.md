# AREA regression checks

Run `npm run test:contracts` before every deployment. These dependency-free contract tests protect the most important database invariants while full browser and live-database integration coverage is being added.

**Previous verified release snapshot (31 December 2026):** PR #59 passed 183/183 contract tests, TypeScript, and the Next.js production build (17 static pages generated). PR #59 is merged; repository and production migration histories match at 204/204. `private.ac_ledger` RLS and its explicit deny policy are verified, with trusted service-role access preserved. Production deployment `dpl_5G2jSXESAfeyShZyLyVMiPpFRgeJ` is READY; homepage and events returned 200, signed-out wallet, territory, and notifications routes reached the login gate, and the latest runtime error scan was clean. PR #60 adds regression coverage for three route-level session verification gaps. The authenticated citizen creation journey still requires a real test identity and is not claimed complete.

## Required release gates

- [x] Contract tests pass (183/183 on PR #59).
- [x] Navigation unread indicators preserve an unknown state on failed count queries instead of displaying false zeroes or clearing the app badge.
- [x] Typecheck passes.
- [x] Next.js production build passes (17 static pages generated).
- [ ] Signup succeeds with a normal citizen username.
- [x] Block-list and session-verification failures fail closed across social surfaces; normal signed-out guest access remains available.
- [x] Core account, wallet, bookmarks, and private inbox read failures reach the retry boundary instead of rendering false empty states.
- [x] Event, territory, and Market routes distinguish expected signed-out sessions from session-verification failures; sensitive actions remain unavailable when session state is unknown.
- [x] Class grade ladder and charter thresholds are read from one database source.
- [x] Public Chronicle reads can evaluate the hardened `is_area_admin()` RLS helper for anonymous visitors without exposing the admin table.
- [x] `private.ac_ledger` has RLS enabled and an explicit deny policy; anon/authenticated direct grants remain absent and trusted service-role access is preserved.
- [x] CI workflows do not retain write-capable Git credentials while executing PR-controlled SQL; automatic branch pushes from the privacy workflow are removed.
- [x] Grade-promotion notification trigger uses an empty SECURITY DEFINER search path.
- [x] Gbas Gbos author embeds use the explicit posts-author foreign key.
- [ ] Reserved owner signup succeeds only with valid proof; invalid proof never creates an auth user/profile/wallet/admin.
- [ ] Email confirmation works from a different browser/device; PKCE code and token-hash links both establish a session and route to `/entry`.
- [ ] Refresh after awakening resumes at the ability reveal.
- [ ] Refresh after class roll resumes at the class reveal without another grant.
- [ ] Repeated roll returns the same class and does not add AC.
- [ ] Slums encounter reward is credited exactly once.
- [ ] No active territory does not strand a citizen.
- [ ] Waitlist race: capacity reached between preflight and auth insert is handled as waitlist, not generic failure.
- [ ] Existing citizen sessions and sign-in remain valid.
- [ ] Mobile smoke test at 360px width.

## Shared interaction-state and authentication regression gates

- [ ] Supabase Auth Site URL is `https://area-woad.vercel.app`; redirect allow-list includes `https://area-woad.vercel.app/auth/callback` (local callback only for local development).
- [ ] A newly generated signup confirmation link, opened from a different browser/device, establishes a session on the callback response and opens `/entry` without showing the sign-in form.
- [ ] Both PKCE `code` and `token_hash` + `type=signup` confirmation formats work; recovery links still route to `/reset-password`.
- [ ] Invalid, expired, replayed, or malformed confirmation links fail safely with a useful recovery path and no open redirect.
- [ ] Single-action and keyed action state announce pending, success, and error; repeat taps are blocked per key; independent entities can proceed concurrently; success appears only after server confirmation.
- [ ] Raw provider/database/policy errors are sanitized; uncertain writes are reconciled before retry; confirmed writes are not downgraded because a later refresh failed.
- [ ] Street polls, social actions, replies, composer, community reports, Commons chat, event actions, territory transitions, Wolves and Gbas Gbos use shared feedback without losing domain-specific copy or confirmation requirements.
- [ ] Challenge invitation, expiry, resolution and paid escalation use one per-challenge transition lock and preserve Chronicle outcome semantics.
- [ ] A timed-out paid escalation is reconciled against the same citizen's accepted request before retry; the UI never invites a second charge for an already-committed step.
- [ ] First-party AC gifts call transfer_ac_idempotent with a stable request ID; same ID/same payload returns the same transaction, same ID/different payload is rejected, and duplicate retries create one ledger row and one debit/credit.
- [ ] Transfer request IDs survive reloads/tabs without storing recipient, amount or note in browser storage; only a SHA-256 payload fingerprint and UUID are persisted.
- [ ] The transfer RPC is not executable by anon, is executable by authenticated users only, and has an empty search path.
- [ ] A committed gift remains success if wallet refresh fails; the UI tells citizens not to send it again because the balance view is stale.
- [ ] Market purchase/equipment actions reconcile against citizen_inventory before presenting an uncertain RPC as failure.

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


## Current holistic audit notes — 2 January 2027

- Repository and production migration histories match at 205/205. Migration 20270101235609_area_ac_transfer_idempotency is applied.
- The migration adds private.ac_ledger request_id/request_payload metadata and a unique sender/request index. The new transfer_ac_idempotent SECURITY DEFINER RPC has an empty search path, is executable by authenticated users, and is not executable by anon. The legacy transfer_ac wrapper remains backward compatible.
- A production transaction-only test verified same-ID retries return the same transaction, create one ledger row and debit/credit once; mismatched payload reuse is rejected; distinct IDs and the legacy wrapper work. The transaction rolled back. Existing wallet/ledger row counts remain 4/5; no real gift or persistent balance mutation was made.
- The production security advisor reports 9 anon-callable and 106 authenticated-callable public SECURITY DEFINER functions after the new RPC. The anon count is unchanged; the additional authenticated function is intentional. Critical security findings: 0. Leaked-password protection remains disabled and requires an auth-configuration review.
- The privacy CI workflow's former write-capable token and auto-push design is removed in PR #59. Both workflows use read-only permissions and checkout without persisted Git credentials.
- Waitlist submission remains intentionally public but has no per-IP abuse limit. This is a follow-up, not a reason to expose or revoke unrelated RPCs.
- PRs #61–#69 are merged; PR #69 production is READY and aliased to https://area-woad.vercel.app. PR #69 preview passed 205 contract tests, TypeScript and Next.js build.
- PR #70 contains wallet transfer idempotency, shared wallet/Market feedback, two Node regression files and a rollback-only SQL harness. Its preview, merge and production app rollout remain pending.
- No real separate-browser signup confirmation, fully authenticated citizen creation journey, or live social activity loop is claimed as end-to-end verified. No real AC gift was sent as part of the idempotency test.


## Historical audit notes — 13 December 2026 (retained for provenance)

### Free-first validation
- Vercel's existing build runs `npm run test:contracts`, `npm run typecheck`, and the Next.js production build through the repository's `prebuild` hook. Avoid a duplicate paid CI provider or duplicate full builds.
- A free GitHub Actions PostgreSQL 17 service now runs the independent privacy RLS matrix against an isolated disposable database. It applies the exact canonical privacy migration SQL and rolls back its fixture transaction.
- This harness validates PostgreSQL RLS behaviour and policy composition. It is not a complete Supabase Auth/Storage/Realtime emulator and does not replace a later Supabase-specific smoke test.
- No Supabase development branch, paid add-on, or production database test fixture is required.

### Historical migration accounting (13 December baseline)
- At that historical checkpoint there were 164 remote migration records and 172 local SQL migration files.
- 164 remote records have exact same-version local source files; 0 remote-only records remain.
- 164 local files have a same-version remote record; 8 local-only files remain.
- Both fair-entry versions (`20261212140821` and `20261212180021`) now have separate local files containing their exact recorded SQL.
- 87 timestamp-only filename alignments and ten restored historical source files are documented in `docs/AREA_MIGRATION_RECONCILIATION.md`.
- Eight local-only files remain: three legacy migrations whose effects exist live but were never recorded in remote history, plus three feature and two privacy migrations confirmed absent from production.
- No migration history repair or production schema change has been made.

### Privacy fixes staged independently
- Reactions and repost metadata inherit parent-post RLS visibility.
- Standalone/open/approval-community events remain visible; invite-only community events are limited to members and their creator.
- RSVP aggregate counts use the same event visibility rule; individual RSVP rows remain owner-only.
- Poll publishing is separated from the social privacy migration.
- The two canonical privacy migrations are committed and passed the free PostgreSQL 17 RLS harness. They remain unapplied to production; full Supabase-specific verification remains open.

### Security advisor interpretation
- The current security advisor reports no critical findings.
- The 12 tables flagged for RLS-without-policy were checked: all have no SELECT/INSERT privilege for anon or authenticated roles. This is intentional private/RPC-only access, not an exposed-table leak.
- Public-executable SECURITY DEFINER functions were reviewed individually. Do not blanket-revoke them. The event-count RPC has an independent privacy migration tested on PostgreSQL 17; production remains unchanged.
- The performance advisor reports 17 unindexed foreign keys and 21 unused indexes as informational findings. Do not drop unused indexes from low-traffic production statistics; review foreign keys against actual query paths before adding indexes.

### Release gates recorded at the historical 13 December checkpoint
- **Passed:** GitHub Actions PostgreSQL 17 RLS integration run #16 (`49120195250`) applied both canonical privacy migrations and passed the anon/member/non-member/event-creator assertions.
- **Passed on current source:** Vercel prebuild contract tests and typecheck; Next.js production build compiled and generated all 15 static pages. Deployment finalization is being checked.
- Decide how to handle the three manually-applied legacy migrations in remote history before any `db push`; keep the five new feature/privacy migrations unapplied until production release is explicitly approved.
- **Passed on isolated PostgreSQL 17:** the three pending entry/Street migrations plus atomic poll, invalid-poll rollback, reply idempotency/key-reuse rejection, anon execute denial, SECURITY INVOKER posture, and Lapo Senior Man/AC/awakening/encounter restoration. Full Supabase-specific Auth/RLS smoke tests and the history-only repair for three manually-applied legacy versions remain open before production application.
- Review and explicitly approve any production DDL or deployment separately.

## Historical follow-up migration and privacy work — 13 December 2026

- 87 timestamp-only migration filename mismatches have been aligned on `audit/migration-reconstruction-20261213`; SQL contents were not changed.
- Three historical local-only files have live schema effects but no remote history rows. Three feature migrations and two privacy migrations are confirmed absent from production. Ten historical source files have now been restored to their recorded remote versions, including both fair-entry versions.
- Two independent, canonical privacy migrations were generated by the official Supabase CLI in CI and guarded by `tests/area-privacy-contract.test.mjs`. They are not applied to production.
- The event migration keeps standalone events and events in open/approval communities public, permits event creators to read their own events, and restricts invite-only community events and their RSVP aggregates to members.
- The official Supabase CLI generated canonical migration filenames in CI. The exact migration files passed the isolated PostgreSQL test; they remain unapplied to production pending the remaining migration-history and Supabase-specific release checks.


## Additional migration evidence

All 164 remote migration sources are now restored exactly. The live admin-metric function differs from its recorded later correction and remains a separate review item. The Chronicle consequence-chain source has been recovered and restored locally. The grade-notification and admin-posting-bypass sources were reconstructed from retained DDL query text and restored locally. The later admin-metric correction remains unresolved; no remote history repair was performed.


## Recovered migration sources — 13 December 2026

- Split the combined owner badge/report source into the two remote-recorded migrations for the owner helper and admin report links.
- Aligned the achievement milestone view and financial engine index sources to their recorded remote migration versions.
- Reconstructed the grade-promotion notification and admin-posting-bypass migration sources from retained PostgreSQL statement history.
- These files are historical recovery only. They were not applied to production. The later admin behaviour-metric correction remains unresolved because retained query text contains a candidate function body that differs from the current live definition.


The current live `get_area_admin_overview()` definition was matched to the recovered `20261208215118_add_area_behaviour_metrics_to_admin_overview.sql`. The later `20261208215151_correct_multi_participant_thread_metric` record remains unresolved because a different candidate function body is retained in query statistics but is not the live definition.


### Privacy patch refinement

The event-read policy deliberately mirrors the existing community-post access contract: standalone events and events in `open` or `approval` communities remain publicly discoverable; only `invite_only` community events require membership (with an explicit creator exception). The RSVP-count RPC applies the identical rule. This avoids over-restricting open communities while closing the invite-only metadata leak. Live production policies and the event-count function were inspected read-only; no production change was made.


### Isolated RLS integration matrix prepared

Added `supabase/tests/area_privacy_rls.sql`, which must only be run on a disposable Supabase preview branch after both canonical privacy migrations are applied. It creates fixture identities and records in one transaction and rolls them back. Assertions cover anonymous visitors, invite-only community members, non-members, and event creators; they also verify that open-community events remain public, invite-only reaction/repost metadata follows parent-post visibility, RSVP rows remain owner-only, and aggregate RSVP counts follow event visibility. The script passed in GitHub Actions run `49120195250` on the free disposable PostgreSQL 17 service; no Supabase branch was needed.


The Chronicle consequence-chain migration source was reconstructed from retained PostgreSQL DDL query text. Its self-referencing follow-up column/index and owner-only follow-up RPC are present live. The recovered RPC body matches the live function after PostgreSQL normalizes default-argument casts and schema qualification.


The Chronicle consequence-chain migration was reconstructed from the remote history ledger. The latest repository count is 172 local migration files against 164 remote records, with zero remote-only records and eight local-only files.


### Independent release regression scripts

- `supabase/tests/area_privacy_rls.sql` tests social metadata and event/RSVP privacy with anon, member, non-member, and event creator roles. It is rollback-only and must run on a disposable preview branch after the two canonical privacy migrations are applied.
- `supabase/tests/area_street_reliability.sql` tests atomic poll publication, rejection without partial post creation, reply idempotency/reused-key rejection, and the authenticated entry-resume RPC. It is also rollback-only and must run after the three local-only feature migrations are applied to that preview branch.
- Poll publishing is now separated from social metadata privacy in the local migration source. Social privacy is staged independently in `20261213140634_area_private_social_reads.sql`; event privacy remains in `20261213140635_area_private_event_reads.sql`.


### Free PostgreSQL RPC integration

The GitHub Actions workflow now includes a second PostgreSQL 17 job that applies the three pending entry/Street migrations to an isolated disposable schema and runs `area_street_reliability.sql`. It checks atomic poll creation and validation rollback, reply idempotency and key-reuse rejection, anon execution denial, SECURITY INVOKER posture, and restoration of the configured Lapo Senior Man starting AC/grade plus saved awakening and encounter state. This is a focused PostgreSQL harness, not a full Supabase emulator; the run result is recorded on PR #2.


### Latest free PostgreSQL integration result — 13 December 2026

GitHub Actions run `49118837556` completed successfully. Both jobs passed:
- `postgres-rls`: canonical privacy migrations applied; anonymous/member/non-member/event-creator and RSVP visibility assertions passed.
- `street-rpc`: all three pending feature migrations applied to an isolated PostgreSQL 17 harness; poll publishing, invalid poll rollback, reply idempotency, authorization posture and entry-state restoration assertions passed.

These are real PostgreSQL integration runs with a minimal Supabase-compatible harness. They do not claim to emulate Supabase Auth token issuance, Storage, Realtime, or all production policies. No production database or user data was touched.


### Reproducible dependency install

A free GitHub Actions job now generates and commits `package-lock.json` with npm 10 / Node 22 after the isolated database checks pass. This pins the resolved dependency graph for Vercel builds without adding a paid service or runtime dependency.


### Migration history recovery status

All 164 remote migration records now have exact local source files. The original SQL was recovered from the remote migration ledger, including both distinct fair-entry versions. Eight local-only files remain: three legacy SQL files whose effects are present live but were not recorded in the remote ledger, and five new feature/privacy migrations not applied to production. No remote history repair or production DDL was performed. The admin-metric correction's original SQL is restored, but its function body differs from the current live definition and is flagged for review.


### Migration reconciliation result

All 164 remote migration versions now have exact local files; no remote-only records remain. The eight local-only versions are three manually-applied legacy migrations whose live effects have been verified, plus five new feature/privacy migrations not applied in production. The duplicate fair-entry versions are both restored separately. The admin-metric correction's original source is restored, but the live function differs and remains flagged for review.
