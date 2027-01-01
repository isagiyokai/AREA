# AREA system map and Coordinate Engine audit baseline

**Snapshot:** 31 December 2026  
**Repository:** `isagiyokai/AREA`  
**Audit baseline:** 1 January 2027; shared interaction feedback and signup-confirmation routing batch.  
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
| Tracked files | 378 |
| Next.js App Router page files | 27 |
| React component files | 43 |
| Node contract test files | 44 |
| Supabase SQL migrations | 204 |
| Supabase database migration records | 204 |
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

- Repository and production each report 204 migrations, and their exact version sets match. The older 164-remote / 172-local sections in the reconciliation and release-gates documents are retained as historical evidence, not current state.
- All inspected application tables in `public` and `private` have RLS enabled. All 11 private application tables report RLS enabled.
- `private.ac_ledger` now has RLS enabled and an explicit deny-all policy for client roles. Direct grants to `anon` and `authenticated` remain absent; `service_role` retains SELECT, INSERT, and UPDATE and bypasses RLS as intended. RLS is not forced. Five existing ledger rows remain present; no balances or ledger records were changed.
- `private.wallet_accounts` and `private.ac_ledger` both have RLS and explicit server-managed-only policies. Trusted server/database-owner operations remain the supported access paths.
- Supabase reports 124 public SECURITY DEFINER functions: 9 are callable by `anon` (all 9 are also callable by `authenticated`), 105 are callable by `authenticated`, and 19 are callable by neither client role. These are review counts, not proof of vulnerabilities. All 105 client-callable functions have an empty search path; the one remaining public-search-path function is a database trigger and is corrected by the current hardening migration. The leaked-password-protection warning remains open.
- The admin-prefixed SECURITY DEFINER functions inspected explicitly check `is_area_admin()`. Eight authenticated-callable functions lack a direct `auth.uid()` or admin check: five are read-only, one delegates to the participant-guarded argument resolver, one resolves a territory challenge only after its deadline using deterministic vote rules, and one is the intentionally public waitlist submission. The waitlist currently has no per-IP abuse limit and remains a follow-up.
- The warning-level performance advisor query returned no findings in this pass. Re-run the informational index review before adding or removing indexes; do not act on stale counts.

### Application and testing

- Territory and event pages surface failed supporting reads. The home feed also captures its primary post-query failure in `initialLoadError` and displays a citizen-facing retry message; `tests/area-home-load-errors.test.mjs` covers this. The earlier system-map note about a silent home-feed failure was stale and has been corrected against the current source. A further pass found session lookup errors silently treated as signed-out states on events, territories, and Market; PR #60 makes those paths explicit and fail-closed.
- Class grade ladders and charter thresholds have one database source: `private.area_grade_config(text)`. Promotion and charter RPCs call it, and authenticated UI reads it through `public.get_area_grade_ladder(text)`.
- PR #59 passed 183/183 contract tests, TypeScript, and the Next.js production build. The release-gates document is refreshed in the current audit batch; historical 164/172 migration counts remain labelled as historical.
- The privacy integration workflow previously combined write-capable repository permissions, persisted checkout credentials, and execution of PR-controlled SQL through `psql`. The current PR removes write permission and auto-push, disables persisted checkout credentials in both workflows, and adds a regression test.
- Vercel production is READY on merge commit `f0ef55b`. Homepage and events returned 200; signed-out wallet, territory, and notifications requests reached the login gate; the latest production error scan was clean.

## 6. Shared interaction-state and action-feedback contract

Citizen actions use a shared interaction model: idle → pending → success or error. Pending state disables repeat submission and announces the current operation; success confirms the committed outcome; errors remain adjacent to the control and are announced accessibly. Keep domain-specific labels and recovery instructions, but do not make each component invent its own state semantics. Never show success before the server/database operation succeeds. Uncertain writes must be reconciled before retry where idempotency is not guaranteed.

The shared primitives are `src/lib/use-area-action-state.ts` and `src/components/area-action-feedback.tsx`. Initial adoption covers follow, community membership, and event-host edits/cancellation. Remaining interaction surfaces are to be migrated in coordinated groups, not mechanically rewritten.

Signup confirmation accepts PKCE `code` callbacks and Supabase `token_hash` callbacks. Both establish a session on the callback response and redirect to the safe post-signup entry path. Confirmation must not route a new citizen to the ordinary sign-in page.

## 7. Coordinate Engine: repository-wide review protocol

For every material change, and periodically across the whole repository:

1. **Map:** inspect routes, components, shared libraries, RPCs, triggers, policies, schema/migrations, edge functions, environment/config, CI, and deployment paths.
2. **Trace:** follow important state transitions end-to-end from UI input through server/client boundary, database authorization, writes, notifications, and return destinations.
3. **Compare:** find duplicate rules, conflicting definitions, dead paths, stale documentation, parallel implementations, inconsistent error states, and mismatched migrations.
4. **Challenge:** test unauthenticated, wrong-owner, cross-community, blocked-user, missing-row, duplicate, concurrent, stale-session, malformed-input, and retry-after-timeout cases where relevant.
5. **Model effects:** assess incentives, agency, privacy, fairness, economy, governance, network effects, and second-order consequences.
6. **Refactor carefully:** prefer a coherent shared rule or smaller abstraction over repeated patches. Do not perform a broad rewrite without dependency mapping, regression coverage, staged delivery, and a rollback-safe plan.
7. **Verify:** run contract tests, typecheck, production build, relevant SQL harnesses, security/performance advisors, preview checks, and production smoke checks as applicable.
8. **Report honestly:** distinguish static tests, isolated database tests, authenticated browser journeys, and live citizen activity. Never claim one proves another.

## 8. Priority audit queue

1. **P0 — Signup confirmation journey:** verify PKCE and token-hash links from a separate browser/device; both must establish a session and land at `/entry`, while invalid/expired links provide a useful recovery path.
2. **P0 — Shared interaction feedback:** expand the common pending/success/error contract across Street, polls, events, territories, Gbas Gbos, Wolves, Commons, and Chronicle without flattening domain-specific feedback.
3. **P1 — CI trust boundary:** keep PR workflows read-only, disable persisted checkout credentials, and never auto-push generated files from jobs that execute PR-controlled SQL. PR #59 implements these protections and adds regression coverage.
4. **P1 — SECURITY DEFINER review:** keep the 124-function inventory current. Client-callable functions must have an empty search path and explicit operation-appropriate authorization; preserve intentional public aggregate, invite-preview, waitlist, and post-deadline resolution behavior.
5. **P1 — Shared rule authority:** grade ladder/charter threshold duplication has been removed; continue tracing other duplicated eligibility, progression, and permission rules.
6. **P1 — Consistent load/action states:** loading, empty, partial, error, retry, and action-in-flight states are being standardized. PR #60 closes three session-verification gaps in events, territories, and Market; continue the same audit across remaining route and component boundaries.
7. **P1 — Citizen journey integration:** exercise signup → entry → Street → territory → event → invite → RSVP/reminder → Chronicle with isolated test identities and cleanup; do not seed fake production activity.
8. **P2 — Waitlist abuse resilience:** design a privacy-conscious per-IP or equivalent rate limit before the waitlist is used at scale; avoid retaining raw IP data without a clear retention policy.
9. **P2 — Auth configuration:** review leaked-password protection and enable it if supported by the current plan and signup policy.
10. **P2 — Migration/documentation reconciliation:** repository and production are now 204/204; preserve old migration reconstruction notes as history and identify duplicate/superseded migrations before considering consolidation.
11. **P2 — Query/index review:** re-run the informational index advisor and inspect query plans before changing indexes.
12. **P2 — Build efficiency: retain free regression gates while measuring whether GitHub Actions and Vercel repeat the same checks unnecessarily.

## 9. Explicit non-goals

- No production data reset, fake activity, or mass account changes.
- No blanket revocation of SECURITY DEFINER execution.
- No blanket enabling of RLS without matching access design and tests.
- No migration squashing or deletion of historical migrations as a cosmetic cleanup.
- No broad rewrite just to make the architecture look cleaner.
- No claim that deployment readiness proves complete authenticated user journeys.
