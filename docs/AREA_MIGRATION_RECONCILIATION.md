# AREA migration reconciliation

**Scope:** read-only production history inspection plus repository filename alignment.  
**Production project:** `bxztezwmxjsxxmxqiaxn`  
**Reference branch:** `experience/first-session-handoff`  
**Follow-up branch:** `audit/migration-reconstruction-20261213`

## Current accounting

- Remote migration records: **164**
- Local SQL migration files: **156**
- Remote records with a local file sharing the normalized migration name: **148**
- Local files with a same-name remote record: **147** (the fair-entry migration is duplicated remotely)
- Timestamp-only filename alignments made on this branch: **0**
- Remote records without a same-name local file: **16**
- Local files without a same-name remote record: **9**
- Duplicate remote migration name: `area_fair_entry_roll_and_slums_encounters` at `20261212140821` and `20261212180021`.

The 0 changes below are path-only renames. Each destination reuses the exact original Git blob SHA; no migration SQL bytes were changed. This aligns local versions to already-recorded remote versions where the normalized migration name is unique. No Supabase migration history was edited.

## Timestamp alignments made

| Previous local filename | Aligned filename |
|---|---|


## Unmatched remote history

These records have no local file with the same normalized name. Some correspond to combined local migrations; others have no recoverable source file in the current branch. Do not mark them reverted or delete history rows based on names alone.

- `20261123204001` — `area_initial_social_schema`
- `20261123211048` — `area_secure_default_api_privileges`
- `20261123212142` — `area_harden_profile_and_signup`
- `20261123212148` — `area_move_wallet_balance_private`
- `20261123212154` — `area_create_private_wallet_on_signup`
- `20261123212715` — `area_secure_private_wallet_rls`
- `20261123212727` — `area_explicitly_deny_client_wallet_access`
- `20261126121853` — `grant_mrrobot_owner_and_public_admin_badge`
- `20261126122109` — `area_admin_reply_report_links`
- `20261127092054` — `use_milestone_dates_for_community_achievements`
- `20261128075039` — `area_financial_engine_indexes_and_admin_probe_hardening`
- `20261206161435` — `20261206173000_area_chronicle_consequence_chain`
- `20261208133821` — `allow_grade_promotion_notifications`
- `20261208215118` — `add_area_behaviour_metrics_to_admin_overview`
- `20261208215151` — `correct_multi_participant_thread_metric`
- `20261208220428` — `allow_area_admin_to_publish_without_territory_membership`

### Candidate content-level mappings

- Local `20261126150000_owner_badge_and_reply_report_links.sql` contains the live `is_area_admin_profile(uuid)` and `get_area_admin_overview()` definitions, including reply-to-post report context. These are candidate source coverage for remote `grant_mrrobot_owner_and_public_admin_badge` and `area_admin_reply_report_links`. The original split migration SQL is not available locally.
- Local `20261127101000_refine_achievement_milestone_timestamps.sql` defines the `citizen_achievements` view with earned timestamps. The live view contains that structure plus later achievement unions; candidate mapping to remote `use_milestone_dates_for_community_achievements`.
- Local `20261128090300_area_financial_engine_indexes.sql` creates `private.area_payment_orders_package_key_idx` and tightens `is_area_admin_profile(uuid)` execution grants. The index is present live; candidate mapping to remote `area_financial_engine_indexes_and_admin_probe_hardening`.
- Local argument sparring, argument notifications and follows migrations have corresponding live tables/functions. Their exact historical migration versions are not identifiable from the current history names; they may have been applied outside migration tracking or absorbed into an earlier baseline. Do not infer a repair version.

## Unmatched local files

- `20261124082000_argument_sparring.sql`
- `20261124082500_argument_notifications.sql`
- `20261124101500_citizen_follows.sql`
- `20261126150000_owner_badge_and_reply_report_links.sql`
- `20261127101000_refine_achievement_milestone_timestamps.sql`
- `20261128090300_area_financial_engine_indexes.sql`
- `20261212161200_area_entry_resume_state.sql`
- `20261212190000_area_street_atomic_polls_and_private_social_reads.sql`
- `20261212200000_area_reply_idempotency.sql`

### Classification

**Historical effects observed live, exact version mapping unresolved**
- `20261124082000_argument_sparring.sql`: live `argument_challenges`, `argument_escalation_requests`, and challenge/escalation RPCs exist.
- `20261124082500_argument_notifications.sql`: live `notifications` table exists.
- `20261124101500_citizen_follows.sql`: live `follows` table exists.
- `20261126150000_owner_badge_and_reply_report_links.sql`, `20261127101000_refine_achievement_milestone_timestamps.sql`, and `20261128090300_area_financial_engine_indexes.sql`: see candidate mappings above; corresponding live functions/view/index were found.

**Pending feature migrations confirmed absent from production**
- `20261212161200_area_entry_resume_state.sql`: `get_area_entry_state()` is absent.
- `20261212190000_area_street_atomic_polls_and_private_social_reads.sql`: `publish_area_poll()` is absent; the privacy policy correction is not live.
- `20261212200000_area_reply_idempotency.sql`: `create_area_reply()` and `replies.client_request_id` are absent.

## Duplicate fair-entry history record

One local file maps to the earlier remote version `20261212140821`. A second remote row with the same normalized name exists at `20261212180021`. The second row's original SQL is not recoverable from the migration list endpoint. It is not safe to delete, revert, or map it to a different local file until its original SQL/content is recovered or the schema effects are independently reconstructed.

## Independent privacy patches prepared

The repository now contains two separate SQL patches:

1. `supabase/patches/area_private_social_reads.sql` — reaction/repost SELECT policies inherit parent-post visibility.
2. `supabase/patches/area_private_event_reads.sql` — community-linked event visibility and RSVP aggregates use the same membership rule.

These are **patch sources, not applied migrations**. They are deliberately not placed in the migration directory because the Supabase CLI is not available in this environment to generate canonical migration filenames with `supabase migration new`. Convert each patch into its own migration with the CLI, review the generated files, and test on an isolated database before applying to production.

## Release boundary

- PR #1 was squash-merged into `experience/first-session-handoff` at `0ad70d0e2f7858e88357a5f9f7cf00b5ed791579`.
- `main` remains behind that integration branch; no production deployment was requested or performed.
- No production DDL, data, migration history, auth state, or payment state was changed.
- No Supabase development branch was created because it can incur additional usage charges.

## Required next steps

1. Recover the original SQL or authoritative schema effects for the 16 unmatched remote records, especially the duplicate fair-entry version.
2. Determine whether the three legacy local-only migrations were applied outside migration tracking or are represented in the initial baseline.
3. Generate canonical independent migration files from the two patch sources using `supabase migration new`.
4. Run anonymous/member/non-member/creator RLS tests and event-count RPC tests on an isolated database.
5. Reconcile pending entry-resume, poll-publish and reply-idempotency migrations independently.
6. Only after exact history mapping, backup/restore planning and test verification, request production migration approval.
