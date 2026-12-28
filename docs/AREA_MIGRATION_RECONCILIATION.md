# AREA migration reconciliation

**Latest verified snapshot (28 December 2026):**
- Remote migration records: **202**
- Local SQL migration files: **202**
- Remote versions missing locally: **0**
- Local versions missing remotely: **0**
- Exact version-set alignment: **202/202**
- The latest `20261228074359_grant_anon_area_admin_policy_helper` migration grants anonymous execution only on the hardened boolean RLS helper; the stored SQL is the exact source used for the local migration file. The preceding `20261228073325_area_grade_ladder_source_of_truth` migration remains aligned as well.

The accounting below is retained as historical evidence from the earlier 164/172 reconciliation snapshot; it is not the current state.

**Scope:** read-only production history inspection plus exact source recovery.  
**Production project:** `bxztezwmxjsxxmxqiaxn`  
**Reference branch:** `experience/first-session-handoff`  
**Follow-up branch:** `audit/migration-reconstruction-20261213`

## Current accounting

- Remote migration records: **164**
- Local SQL migration files: **172**
- Remote records with a same-name local migration: **164**
- Local files with a same-name remote record: **164**
- Remote records without a same-name local file: **0**
- Local files without a same-name remote record: **8**
- Timestamp-only filename alignments: **87**
- Both fair-entry versions are now represented separately: `20261212140821` and `20261212180021`.

All 164 remote versions now have exact local source files. The eight local-only files comprise three legacy SQL files whose effects are present live but were never recorded in remote migration history, plus five newer feature/privacy migrations not yet applied to production. No remote migration-history rows were changed.

## Timestamp alignments made

| Previous local filename | Aligned filename |
|---|---|
| `20261124223000_public_callouts_no_acceptance.sql` | `20261124213046_public_callouts_no_acceptance.sql` |
| `20261124224500_post_reactions.sql` | `20261124213327_post_reactions.sql` |
| `20261124233000_area_polls_and_quotes.sql` | `20261124215039_area_polls_and_quotes.sql` |
| `20261124235000_social_post_notifications.sql` | `20261124215540_social_post_notifications.sql` |
| `20261125001000_citizen_post_bookmarks.sql` | `20261124220300_citizen_post_bookmarks.sql` |
| `20261125133000_area_mentions_and_hashtags.sql` | `20261125124731_area_mentions_and_hashtags.sql` |
| `20261125134000_area_hashtag_token_boundary.sql` | `20261125124757_area_hashtag_token_boundary.sql` |
| `20261125135000_area_mention_deduplication.sql` | `20261125124842_area_mention_deduplication.sql` |
| `20261125141000_area_unilateral_argument_escalation.sql` | `20261125125154_area_unilateral_argument_escalation.sql` |
| `20261125142500_activate_legacy_public_callouts.sql` | `20261125125451_activate_legacy_public_callouts.sql` |
| `20261125160000_area_direct_messages_and_owner_console.sql` | `20261125131936_area_direct_messages_and_owner_console.sql` |
| `20261125161500_area_direct_message_notifications.sql` | `20261125132459_area_direct_message_notifications.sql` |
| `20261125162000_allow_direct_message_notifications.sql` | `20261125132538_allow_direct_message_notifications.sql` |
| `20261126130000_area_admin_profile_report_targets.sql` | `20261126115216_area_admin_profile_report_targets.sql` |
| `20261126143000_citizen_blocks_and_message_restrictions.sql` | `20261126121955_citizen_blocks_and_message_restrictions.sql` |
| `20261126142500_make_area_class_optional_for_owner_profile.sql` | `20261126132515_make_area_class_optional_for_owner_profile.sql` |
| `20261126144500_enable_realtime_for_public_conversations.sql` | `20261126132855_enable_realtime_for_public_conversations.sql` |
| `20261126152000_add_participation_based_citizen_standing.sql` | `20261126162100_add_participation_based_citizen_standing.sql` |
| `20261126153000_add_gbas_gbos_progression_to_citizen_standing.sql` | `20261126162221_add_gbas_gbos_progression_to_citizen_standing.sql` |
| `20261127100000_add_citizen_achievement_milestones.sql` | `20261127092038_add_citizen_achievement_milestones.sql` |
| `20261127100622_return_actual_wallet_balance_after_agbero_entry.sql` | `20261127100719_return_actual_wallet_balance_after_agbero_entry.sql` |
| `20261127101515_backfill_starter_introductions_for_existing_entry_tiers.sql` | `20261127101536_backfill_starter_introductions_for_existing_entry_tiers.sql` |
| `20261127101841_notify_starter_introduction_assignments.sql` | `20261127102222_notify_starter_introduction_assignments.sql` |
| `20261128090000_area_financial_engine_v1.sql` | `20261128074734_area_financial_engine_v1.sql` |
| `20261128090030_area_financial_engine_service_rpc.sql` | `20261128074740_area_financial_engine_service_rpc.sql` |
| `20261128090100_area_treasury_verified_topups.sql` | `20261128074856_area_treasury_verified_topups.sql` |
| `20261128090200_area_paid_entry_checkout.sql` | `20261128074955_area_paid_entry_checkout.sql` |
| `20261128090400_area_treasury_provider_fee_reconciliation.sql` | `20261128075054_area_treasury_provider_fee_reconciliation.sql` |
| `20261128090500_area_paystack_failed_payment_handling.sql` | `20261128075202_area_paystack_failed_payment_handling.sql` |
| `20261128090600_area_conservative_topup_bonus_curve.sql` | `20261128075238_area_conservative_topup_bonus_curve.sql` |
| `20261128090700_area_treasury_cohort_metrics.sql` | `20261128075302_area_treasury_cohort_metrics.sql` |
| `20261128090800_area_paid_entry_selection_race_guard.sql` | `20261128075344_area_paid_entry_selection_race_guard.sql` |
| `20261128090900_area_payment_settlement_entry_tier_access.sql` | `20261128075357_area_payment_settlement_entry_tier_access.sql` |
| `20261128091000_area_wallet_payment_receipts.sql` | `20261128075433_area_wallet_payment_receipts.sql` |
| `20261128091100_area_settle_success_after_failed_event.sql` | `20261128075637_area_settle_success_after_failed_event.sql` |
| `20261128100000_area_economy_event_tracking.sql` | `20261128084029_area_economy_event_tracking.sql` |
| `20261128100100_area_economy_event_tracking_invoker.sql` | `20261128084147_area_economy_event_tracking_invoker.sql` |
| `20261128100200_area_economy_event_self_read.sql` | `20261128084212_area_economy_event_self_read.sql` |
| `20261128100300_area_high_value_ac_bundles.sql` | `20261128084335_area_high_value_ac_bundles.sql` |
| `20261128110000_area_society_communities_v1.sql` | `20261128091028_area_society_communities_v1.sql` |
| `20261128110100_area_society_membership_gate.sql` | `20261128091147_area_society_membership_gate.sql` |
| `20261128110200_area_society_creation_and_poll_membership.sql` | `20261128091228_area_society_creation_and_poll_membership.sql` |
| `20261128110300_area_society_member_privacy_and_counts.sql` | `20261128091356_area_society_member_privacy_and_counts.sql` |
| `20261128120000_area_events_and_rsvps_v1.sql` | `20261128091603_area_events_and_rsvps_v1.sql` |
| `20261128130000_area_post_reposts_v1.sql` | `20261128091847_area_post_reposts_v1.sql` |
| `20261128140000_area_communities_created_by_index.sql` | `20261128092155_area_communities_created_by_index.sql` |
| `20261128140100_area_event_rsvp_future_only.sql` | `20261128092242_area_event_rsvp_future_only.sql` |
| `20261128192200_area_lapo_starter_grade_title.sql` | `20261128192007_area_lapo_starter_grade_title.sql` |
| `20261128200000_area_automatic_grade_promotion_engine.sql` | `20261128192842_area_automatic_grade_promotion_engine.sql` |
| `20261128201000_area_promotion_trigger_coverage_and_indexes.sql` | `20261128193000_area_promotion_trigger_coverage_and_indexes.sql` |
| `20261128200000_area_public_promotion_recognition.sql` | `20261128194428_area_public_promotion_recognition.sql` |
| `20261128213000_area_grade_based_daily_privileges.sql` | `20261128202510_area_grade_based_daily_privileges.sql` |
| `20261128220000_area_territory_charter_opportunities.sql` | `20261128203523_area_territory_charter_opportunities.sql` |
| `20261128223000_area_market_member_advantages_and_public_influence.sql` | `20261128204100_area_market_member_advantages_and_public_influence.sql` |
| `20261128233000_area_security_hardening_v1.sql` | `20261128213228_area_security_hardening_v1.sql` |
| `20261128234500_area_column_privilege_hardening.sql` | `20261128213547_area_column_privilege_hardening.sql` |
| `20261128224000_area_society_cross_community_chat.sql` | `20261128214422_area_society_cross_community_chat.sql` |
| `20261128225000_area_society_chat_block_visibility.sql` | `20261128214520_area_society_chat_block_visibility.sql` |
| `20261129093000_restrict_content_report_submission_columns.sql` | `20261129090101_restrict_content_report_submission_columns.sql` |
| `20261129093500_restrict_social_content_insert_columns.sql` | `20261129090322_restrict_social_content_insert_columns.sql` |
| `20261129094000_restrict_admin_profile_probe_rpc.sql` | `20261129090402_restrict_admin_profile_probe_rpc.sql` |
| `20261129094500_lock_poll_structure_after_voting_starts.sql` | `20261129090604_lock_poll_structure_after_voting_starts.sql` |
| `20261129095000_restrict_poll_vote_mutations.sql` | `20261129091258_restrict_poll_vote_mutations.sql` |
| `20261129100000_harden_agbero_release_and_wolves_vote_locking.sql` | `20261129092625_harden_agbero_release_and_wolves_vote_locking.sql` |
| `20261129110000_area_community_member_directory_and_founder_controls.sql` | `20261129104654_area_community_member_directory_and_founder_controls.sql` |
| `20261129111500_area_community_identity_and_rules.sql` | `20261129104928_area_community_identity_and_rules.sql` |
| `20261129113000_area_community_moderation_queue_and_scoped_report_review.sql` | `20261129110643_area_community_moderation_queue_and_scoped_report_review.sql` |
| `20261129114500_area_event_host_management_and_cancellation.sql` | `20261129113732_area_event_host_management_and_cancellation.sql` |
| `20261129130000_area_community_leave_and_ownership_transfer.sql` | `20261129120418_area_community_leave_and_ownership_transfer.sql` |
| `20261129130800_area_community_bans.sql` | `20261129120930_area_community_bans.sql` |
| `20261129162500_area_relationship_aware_discovery.sql` | `20261129183026_area_relationship_aware_discovery.sql` |
| `20261129164000_grant_anon_membership_policy_evaluation.sql` | `20261129183558_grant_anon_membership_policy_evaluation.sql` |
| `20261129164500_area_profile_relationship_context.sql` | `20261129183742_area_profile_relationship_context.sql` |
| `20261129165000_hide_invite_only_community_counts.sql` | `20261129194426_hide_invite_only_community_counts.sql` |
| `20261129201200_validate_admin_ac_adjustment_direction.sql` | `20261129200836_validate_admin_ac_adjustment_direction.sql` |
| `20261129202000_serialize_agbero_owner_obligation_updates.sql` | `20261129201012_serialize_agbero_owner_obligation_updates.sql` |
| `20261130100000_suppress_blocked_social_notifications.sql` | `20261130145528_suppress_blocked_social_notifications.sql` |
| `20261130103000_prevent_new_follows_across_blocks.sql` | `20261130150203_prevent_new_follows_across_blocks.sql` |
| `20261206120000_add_na_lie_snake_reaction.sql` | `20261206112802_add_na_lie_snake_reaction.sql` |
| `20261206130000_area_signup_capacity_and_waitlist.sql` | `20261206145247_area_signup_capacity_and_waitlist.sql` |
| `20261206150000_area_living_chronicle_and_territory_pulse.sql` | `20261206150413_area_living_chronicle_and_territory_pulse.sql` |
| `20261206151000_refine_area_territory_pulse_arrival_counts.sql` | `20261206150510_refine_area_territory_pulse_arrival_counts.sql` |
| `20261206162000_area_chronicle_discussions_and_citizen_decisions.sql` | `20261206152002_area_chronicle_discussions_and_citizen_decisions.sql` |
| `20261206162500_fix_area_chronicle_decision_publish_and_public_discussion_read.sql` | `20261206152042_fix_area_chronicle_decision_publish_and_public_discussion_read.sql` |
| `20261206170000_area_chronicle_decision_outcomes.sql` | `20261206153306_area_chronicle_decision_outcomes.sql` |
| `20261207120000_area_chronicle_outcome_notifications.sql` | `20261207112340_area_chronicle_outcome_notifications.sql` |
| `20261207210000_area_notification_preferences.sql` | `20261207201204_area_notification_preferences.sql` |

## Remote history reconciliation

These eight records have no local file with the same normalized name. Seven are initial schema/security records; one is a later admin-metric correction. The Chronicle consequence-chain record was restored locally and is no longer included here. Do not mark remaining records reverted or delete history rows based on names alone.

- `20261123204001` — `area_initial_social_schema`
- `20261123211048` — `area_secure_default_api_privileges`
- `20261123212142` — `area_harden_profile_and_signup`
- `20261123212148` — `area_move_wallet_balance_private`
- `20261123212154` — `area_create_private_wallet_on_signup`
- `20261123212715` — `area_secure_private_wallet_rls`
- `20261123212727` — `area_explicitly_deny_client_wallet_access`
- `20261208215151` — `correct_multi_participant_thread_metric`

### Recovered historical sources

- `20261206161435_20261206173000_area_chronicle_consequence_chain.sql` was reconstructed from retained DDL: the self-referencing `follows_entry_id` column and partial index, the owner-only follow-up publishing RPC, and its authenticated-only execute grant. The live function body matches the retained DDL after PostgreSQL normalizes default-argument casts and schema qualification.
- `20261126121853_grant_mrrobot_owner_and_public_admin_badge.sql` and `20261126122109_area_admin_reply_report_links.sql` split the former combined owner migration at its original SQL statement boundary. The helper/owner grant and the report-link admin RPC now match their separate remote versions.
- `20261127092054_use_milestone_dates_for_community_achievements.sql` is the prior local achievement-view migration moved to its recorded remote version. Retained query text includes the same six-achievement view definition; the live view has later unions.
- `20261128075039_area_financial_engine_indexes_and_admin_probe_hardening.sql` is the prior local index/privilege migration moved to its recorded remote version.
- `20261208133821_allow_grade_promotion_notifications.sql` was reconstructed from retained DDL query text: notification constraint, trigger function, execute revocation and trigger.
- `20261208215118_add_area_behaviour_metrics_to_admin_overview.sql` was reconstructed from retained DDL query text and matches the current live admin-overview function, including the `EXISTS` check for a reply by someone other than the thread author.
- `20261208220428_allow_area_admin_to_publish_without_territory_membership.sql` was reconstructed from retained DDL query text: the post INSERT policy retains penance and community-membership checks while allowing `is_area_admin()` to bypass the territory gate.
- The three legacy local-only argument/follow migrations have corresponding live tables/functions, but no matching remote version name. Their exact history mapping remains unresolved; do not infer a repair version.

### Additional live effects confirmed for remote-only records

A second read-only schema inspection found the effects of the later unmatched remote records in production, but did not recover their original SQL files:

- `20261208215151` / `correct_multi_participant_thread_metric`: retained query history contains a later aggregate-formula candidate, but the current live function matches the recovered `20261208215118` version. The exact migration source/order is unresolved.
- The seven initial schema/security migrations have live core profile, post, private-wallet and signup structures. Their exact historical SQL is not present in the current Git branch.

These observations establish that the named effects exist; they do **not** establish which local file or manual operation originally created them. The original migration SQL is not recoverable through the Supabase migration-list endpoint, and the expected file paths were not found in this repository's Git history. Keep these entries unresolved until an authoritative source or migration artifact is recovered.

## Local-only files requiring separate treatment

- `20261124082000_argument_sparring.sql`
- `20261124082500_argument_notifications.sql`
- `20261124101500_citizen_follows.sql`
- `20261212161200_area_entry_resume_state.sql`
- `20261212190000_area_street_atomic_polls_and_private_social_reads.sql`
- `20261212200000_area_reply_idempotency.sql`
- `20261213140634_area_private_social_reads.sql`
- `20261213140635_area_private_event_reads.sql`

### Classification

**Historical effects observed live, exact version mapping unresolved**
- `20261124082000_argument_sparring.sql`: live `argument_challenges`, `argument_escalation_requests`, and challenge/escalation RPCs exist.
- `20261124082500_argument_notifications.sql`: live `notifications` table exists.
- `20261124101500_citizen_follows.sql`: live `follows` table exists.

**Recovered historical migrations**
- The combined owner helper/report file has been split into its two recorded remote migrations, preserving the original SQL blocks.
- The milestone view and financial-index migrations have been moved to their recorded remote versions; their SQL content is unchanged.
- The grade-promotion notification and admin-posting-bypass migrations have been reconstructed from retained `pg_stat_statements` DDL query text. These are historical source recoveries, not production changes.

**Pending feature migrations confirmed absent from production**
- `20261212161200_area_entry_resume_state.sql`: `get_area_entry_state()` is absent.
- `20261212190000_area_street_atomic_polls_and_private_social_reads.sql`: `publish_area_poll()` is absent in production; the social privacy correction now has its own independent migration below.
- `20261212200000_area_reply_idempotency.sql`: `create_area_reply()` and `replies.client_request_id` are absent.

## Duplicate fair-entry history record

One local file maps to the earlier remote version `20261212140821`. A second remote row with the same normalized name exists at `20261212180021`. The second row's original SQL is not recoverable from the migration list endpoint. It is not safe to delete, revert, or map it to a different local file until its original SQL/content is recovered or the schema effects are independently reconstructed.

## Independent privacy migrations prepared

The repository now contains two canonical, independent privacy migrations generated by the official Supabase CLI:

1. `20261213140634_area_private_social_reads.sql` — reaction/repost SELECT policies inherit parent-post visibility.
2. `20261213140635_area_private_event_reads.sql` — community-linked event visibility and RSVP aggregates use the same membership rule.

Both exact migration files were applied to a disposable PostgreSQL 17 service and passed the RLS matrix. The generated migrations remain unapplied in production. This validates PostgreSQL policy behaviour, not every Supabase Auth/Storage/Realtime integration detail.

## Release boundary

- PR #1 was squash-merged into `experience/first-session-handoff` at `0ad70d0e2f7858e88357a5f9f7cf00b5ed791579`.
- `main` remains behind that integration branch; no production deployment was requested or performed.
- No production DDL, data, migration history, auth state, or payment state was changed.
- No Supabase development branch was created because it can incur additional usage charges.

## Required next steps

1. Recover authoritative source/history mapping for the 8 remaining unmatched remote records: seven initial schema/security migrations and the later admin-metric correction.
2. Determine whether the three legacy local-only migrations were applied outside migration tracking or are represented in the initial baseline.
3. Generate canonical independent migration files from the two patch sources using `supabase migration new`.
4. The anon/member/non-member/creator RLS and event-count matrix has passed on isolated PostgreSQL 17. The three pending entry/Street migrations and their core RPC regression matrix also passed on isolated PostgreSQL 17. Supabase-specific Auth/Realtime/Storage smoke tests remain open.
5. Reconcile pending entry-resume, poll-publish and reply-idempotency migrations independently.
6. Only after exact history mapping, backup/restore planning and test verification, request production migration approval.


### Recovered DDL source provenance

Some missing historical DDL was recoverable from the database's `pg_stat_statements` query text (1,626 tracked DDL statements and 139 retained pasted-SQL batches at inspection time). This evidence was used for the grade-notification, admin-posting-bypass, admin behaviour-metrics, and Chronicle consequence-chain sources. Query statistics do not preserve a reliable execution timeline, so the `correct_multi_participant_thread_metric` migration remains unresolved: the current live function matches the recovered `add_area_behaviour_metrics` source, while another retained query contains a different aggregate formula. Do not overwrite the live function or infer which query was the final applied version from query statistics alone.


## Free validation route

The repository uses Vercel's existing `prebuild` gate for contract tests, TypeScript and production compilation, avoiding a duplicate paid build service. The `.github/workflows/area-privacy.yml` workflow uses a free GitHub-hosted PostgreSQL 17 service to apply the exact independent privacy patches and run `supabase/tests/area_privacy_rls.sql` in an isolated disposable database. This is a PostgreSQL RLS integration harness, not a full Supabase Auth/Storage/Realtime emulator. No Supabase development branch or production fixture is required.


## Privacy integration verification — 13 December 2026

- GitHub Actions run `49118420185` passed using a disposable PostgreSQL 17 service.
- The job applied `area_private_social_reads.sql` and `area_private_event_reads.sql`, then ran the rollback-only anon/member/non-member/event-creator matrix.
- Verified: invite-only post reaction/repost metadata is hidden from outsiders; visible to members; invite-only event details and aggregates are hidden from outsiders; open/standalone events remain public; event creators retain event access; RSVP rows remain owner-only; anon has no direct RSVP SELECT grant.
- This is a real PostgreSQL RLS integration test, not a complete Supabase emulator. No Supabase development branch or production data was used.


## Entry and Street RPC integration verification — 13 December 2026

GitHub Actions run `49118837556` passed the isolated PostgreSQL 17 Street RPC job. It applied the three pending migrations in order and verified atomic poll creation, rejection of duplicate options without partial post creation, reply idempotency, rejection of request-key reuse with different content, anon execution denial, SECURITY INVOKER posture, and restoration of the configured Lapo Senior Man starting AC/grade, awakening ability, and saved encounter reward. The harness models the relevant PostgreSQL roles/tables/RLS; it is not a full Supabase emulator. The migrations remain unapplied in production.


## Canonical privacy migration verification — 13 December 2026

GitHub Actions run `49119287956` used the official Supabase CLI `migration new` command to generate `20261213140634_area_private_social_reads.sql` and `20261213140635_area_private_event_reads.sql`. It applied those exact files to the disposable PostgreSQL 17 harness and passed the full privacy matrix. The workflow then committed both migrations to this branch and removed the duplicate patch-source files. Neither migration was applied to production.


## Exact remote source recovery — 13 December 2026

The original SQL for every previously unmatched remote version was recovered directly from `supabase_migrations.schema_migrations.statements[1]`. The seven initial schema/security migrations and later admin-metric correction are restored exactly. The two fair-entry versions were compared by SQL content: the old local file was the later `20261212180021` version, and both versions now have their correct independent timestamped files. The remote migration ledger remains untouched.

The admin-metric correction's recorded SQL differs from the currently live function. This divergence is preserved for review; do not replay the historical migration merely to force the live definition to match.
