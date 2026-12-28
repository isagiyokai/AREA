# AREA system map and Coordinate Engine audit baseline

**Snapshot:** 28 December 2026  
**Repository:** `isagiyokai/AREA`  
**Audit baseline:** 28 December 2026; updated after PRs #44–#47 and the grade-ladder migration.  
**Production:** `https://area-woad.vercel.app`

This document is a working architecture map, not a claim that every runtime journey has passed end-to-end testing. Update it when the architecture or audit evidence changes.

## 1. Product invariants

AREA is a living Nigerian digital society. The society itself is the game. The product loop is:

**Curiosity → Connection → Participation → Consequence → Memory → Return.**

System-level invariants:

- No synthetic activity, fake citizens, engagement bait, manipulative streaks, or forced social interaction.
- Class is circumstance, not worth. Innate ability is private and independent of class/dice outcomes.
- Server/database rules are authoritative for currency, entry, ownership, governance, eligibility, voting, and consequences.
- Conflicts require boundaries, counterplay, and meaningful closure.
- Private communities, direct messages, blocks, wallet data, account deletion, and admin operations must preserve their privacy and authorization boundaries.
- Notifications and reminders must correspond to real activity and link to the relevant destination.
- A failed read must never be presented as a true empty state; unsafe actions must stop when required state cannot be verified.
- Improve connected systems before adding disconnected feature machinery.

## 2. Repository and runtime shape

Verified repository inventory at the baseline commit:

| Area | Count / implementation |
|---|---:|
| Tracked files | 370 |
| Next.js App Router page files | 27 |
| React component files | 43 |
| Node contract test files | 37 |
| Supabase SQL migrations | 202 |
| Supabase database migration records | 202 |
| Supabase SQL harness/test files | 16 |
| Edge Functions | 2 |

Runtime stack:

- Next.js 15 App Router and React 19.
- TypeScript.
- Supabase Postgres, Auth, RLS, Realtime, and Edge Functions.
- Vercel for web hosting and deployment.
- Paystack server-side integration for verified payments.
- Dependency-free Node contract tests and PostgreSQL privacy/feature harnesses.

Supabase clients are separated into a browser client (`src/lib/supabase/client.ts`) and cookie-aware server client (`src/lib/supabase/server.ts`). Business operations are distributed between Postgres RPCs, constraints, triggers, RLS policies, server routes, and Edge Functions. This is intentional, but it creates a requirement to keep the rules aligned across all layers.

## 3. Citizen-facing domains and connections

| Domain | Main surfaces | Important connections |
|---|---|---|
| Entry and identity | signup, entry, account, profile | class, grade, private ability, starting AC, introductions, deletion |
| Street | home feed, posts, replies, polls, reactions, reposts, bookmarks | follows, blocks, notifications, promotion, arguments |
| Communities and Commons | society hub, community pages, society chat, invites | membership, moderation, event visibility, blocks, notifications |
| Territories | territory page and board | ownership, membership, passage, duties, obligations, challenges, charter, Street access |
| Gatherings | events page and board | territory/community eligibility, RSVPs, reminders, push, Chronicle recap |
| Consequence | Gbas Gbos, Wolves, penance | reports, witnesses, public judgment, fees, forgiveness, resolution, Chronicle |
| Memory and governance | Chronicle, decisions, territory pulse | event outcomes, voting, discussions, territory history |
| Economy | wallet, market, entry tiers, owner console | ledger, verified payments, AC transfers, fees, treasury, privileges |
| Return and invitation | home return paths, notifications, push | replies, follows, events, community invitations, reminders, unresolved activity |

No feature should be reviewed in isolation where it changes another domain's state or permissions.

## 4. Data and trust boundaries

- `public` contains the application-facing social and society data. Public tables inspected in the baseline have RLS enabled.
- `private` contains server-managed financial, waitlist, awakening, push configuration, and other sensitive state. It is not a substitute for authorization: table grants, schema grants, function grants, and RLS all matter.
- Wallet balance is stored in `private.wallet_accounts`; the transaction ledger is `private.ac_ledger`.
- Verified payment settlement is performed through server-controlled code and privileged database operations; client-submitted payment claims must never credit AC.
- Admin RPCs are privileged entry points. The admin-prefixed functions inspected in this audit explicitly call `public.is_area_admin()`; retain that guard in every privileged path.
- Public aggregate RPCs and invitation-preview/waitlist endpoints may intentionally permit anonymous execution, but their returned fields and abuse limits must be reviewed individually.
- Security-definer functions must use a safe search path, schema-qualified references, and explicit authorization appropriate to the operation.

## 5. Current audit evidence (28 December 2026)

### Database and migrations

- Repository and production each report 202 migrations. The exact version sets now match; the older 164-remote / 172-local section in the reconciliation document is retained as historical evidence, not current state.
- Application tables in `public` and `private` were inspected. `private.ac_ledger` is the one application table found with RLS disabled.
- `private.ac_ledger` currently has no table privileges for `anon` or `authenticated`; `service_role` has SELECT, INSERT, and UPDATE. `anon` has no USAGE on the `private` schema. Therefore the advisor's generic "fully exposed" wording is not supported by the current direct privilege checks. The missing RLS remains a defence-in-depth gap and requires a migration with deliberate access design; do not enable RLS blindly.
- The original wallet hardening migrations enable RLS and revoke client access on `private.wallet_accounts`. The later explicit-deny policy is on `wallet_accounts`, not `ac_ledger`.
- Supabase reports 9 anonymous-executable and 105 authenticated-executable public SECURITY DEFINER functions (124 total), plus a leaked-password-protection warning. The newly granted anonymous helper is `is_area_admin()`: a hardened SECURITY DEFINER boolean check that returns false without an authenticated user; the grade-ladder RPC remains authenticated-only and its private helper is not executable by client roles. Public profiles do not call `is_area_admin_profile(uuid)`, which remains ungranted to client roles; owner status is available only via current-user `is_area_admin()`. These counts are review queues, not proof of vulnerabilities.
- The admin-prefixed SECURITY DEFINER functions inspected explicitly check `is_area_admin()`. Public aggregate functions, invitation preview, waitlist submission, and other user-facing RPCs need function-by-function review.
- Supabase performance lint reported 21 foreign keys without covering indexes and 16 unused-index candidates. Do not add/drop indexes solely from the linter: compare query plans, workload, constraints, and write costs first.

### Application and testing

- Territory and event pages now surface several load failures instead of treating them as empty results. The home feed still logs its primary post-query failure server-side and can render without an explicit citizen-facing failure state; review this as part of a shared page-state standard.
- Class grade ladders and charter thresholds now have one database source: `private.area_grade_config(text)`. Promotion and charter RPCs call it, and authenticated UI reads it through `public.get_area_grade_ladder(text)`. The account and territory pages no longer carry separate grade arrays.
- The release-gates document still contains the old 164/172 migration counts and old 20-test baseline. It needs a verified refresh.
- The current GitHub Actions workflow runs contract tests and typecheck on pull requests. Vercel's build lifecycle also runs the package `prebuild` script, which runs those checks before the Next.js build. Keep release protection, but avoid accidental duplicate expensive builds.
- The current production deployment is READY at `area-woad.vercel.app`. The latest main commit has no GitHub push-triggered workflow run; the repository workflow is pull-request scoped plus manual dispatch.

## 6. Coordinate Engine: repository-wide review protocol

For every material change, and periodically across the whole repository:

1. **Map:** inspect routes, components, shared libraries, RPCs, triggers, policies, schema/migrations, edge functions, environment/config, CI, and deployment paths.
2. **Trace:** follow important state transitions end-to-end from UI input through server/client boundary, database authorization, writes, notifications, and return destinations.
3. **Compare:** find duplicate rules, conflicting definitions, dead paths, stale documentation, parallel implementations, inconsistent error states, and mismatched migrations.
4. **Challenge:** test unauthenticated, wrong-owner, cross-community, blocked-user, missing-row, duplicate, concurrent, stale-session, malformed-input, and retry-after-timeout cases where relevant.
5. **Model effects:** assess incentives, agency, privacy, fairness, economy, governance, network effects, and second-order consequences.
6. **Refactor carefully:** prefer a coherent shared rule or smaller abstraction over repeated patches. Do not perform a broad rewrite without dependency mapping, regression coverage, staged delivery, and a rollback-safe plan.
7. **Verify:** run contract tests, typecheck, production build, relevant SQL harnesses, security/performance advisors, preview checks, and production smoke checks as applicable.
8. **Report honestly:** distinguish static tests, isolated database tests, authenticated browser journeys, and live citizen activity. Never claim one proves another.

## 7. Priority audit queue

1. **P0 — Wallet ledger defence in depth:** design and test RLS for `private.ac_ledger` while preserving service-role settlement and legitimate server access. No production policy change is included in this baseline.
2. **P0 — SECURITY DEFINER review:** classify all 123 public functions by intended caller, data returned, authorization check, search path, and grants. Verify every mutation is identity- or admin-authorized.
3. **P1 — Shared rule authority:** grade ladder/charter threshold duplication has been removed; continue tracing other duplicated eligibility and progression rules.
4. **P1 — Consistent load/action states:** establish a reusable pattern for loading, empty, partial, error, retry, and action-in-flight states across pages.
5. **P1 — Citizen journey integration:** exercise signup → entry → Street → territory → event → invite → RSVP/reminder → Chronicle with isolated test identities and cleanup; do not seed fake production activity.
6. **P2 — Migration/documentation reconciliation:** refresh release gates and migration notes against the current 200/200 baseline; identify duplicate, superseded, or one-off migrations before considering consolidation.
7. **P2 — Query/index review:** inspect the 21 unindexed foreign keys and 16 unused-index candidates against actual query patterns and explain plans.
8. **P2 — Build efficiency:** retain the free regression gates while measuring whether GitHub Actions and Vercel repeat the same checks unnecessarily.

## 8. Explicit non-goals

- No production data reset, fake activity, or mass account changes.
- No blanket revocation of SECURITY DEFINER execution.
- No blanket enabling of RLS without matching access design and tests.
- No migration squashing or deletion of historical migrations as a cosmetic cleanup.
- No broad rewrite just to make the architecture look cleaner.
- No claim that deployment readiness proves complete authenticated user journeys.
