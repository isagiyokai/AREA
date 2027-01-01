# AREA Engineering Model

**Purpose:** Make engineering decisions that preserve AREA as a coherent, evolving digital society. This is an operating model, not a ceremony checklist.

## 1. The governing idea

AREA is not a collection of pages or CRUD features. It is a society whose state moves between people, groups, places, resources, rules, conflicts, and shared memory. Engineering quality is measured by whether the whole society remains coherent while those state transitions happen.

The product arc is **Curiosity → Connection → Participation → Consequence → Memory → Return**. Every material technical change should strengthen or safely support one or more links in that arc without damaging another.

- **Coherence over local cleverness:** a feature must agree with connected domains.
- **Agency over engagement extraction:** invite participation; do not manufacture activity, pressure, streak anxiety, or fake scarcity.
- **Truth over optimistic UI:** distinguish unknown, pending, committed, failed, and partially completed states.
- **Server authority over client confidence:** identity, permissions, money, eligibility, votes, ownership, and consequences are enforced at trusted boundaries.
- **Recoverability over heroic debugging:** failures must be observable, bounded, retry-safe, and reversible where possible.
- **Evidence over confidence:** report what tests actually prove, not what a green build suggests.

## 2. Coordinate Engine change model

Before a material change, resolve this coordinate set. Small changes can record a short note in the PR; high-risk changes need an explicit decision record and rollout plan.

| Coordinate | Required question |
|---|---|
| Intent | What citizen need or system invariant does this serve? |
| Interpretation | What other plausible meanings or expectations exist? |
| Mechanism | What exact state transition creates the outcome? |
| Authority | Which layer owns the rule: UI, server, RPC, constraint, trigger, or policy? |
| Agency | Who can initiate, observe, refuse, reverse, moderate, or contest it? |
| Connections | Which domains, events, notifications, permissions, or resources depend on it? |
| Consequences | What immediate and second-order effects follow, including incentives and abuse paths? |
| Boundaries | What must remain impossible, private, or unchanged? |
| Evidence | Which tests or observations prove each claim? |
| Uncertainty | What remains unknown, and how does the system fail safely until known? |

Use counterexamples before code: wrong owner, blocked citizen, non-member, stale session, missing row, duplicate tap, concurrent request, timeout after commit, replayed link, deleted account, and partial downstream failure where relevant.

## 3. Model the domain before the component

For each important domain, maintain:
1. **Entities and identity:** what exists, who owns it, and how it is referenced.
2. **State machine:** legal states and transitions; illegal transitions are rejected at the authoritative layer.
3. **Invariants:** conditions that remain true across all paths.
4. **Permissions:** actor × resource × action matrix, including anonymous and cross-tenant cases.
5. **Events and effects:** notifications, ledger entries, counters, progression, Chronicle entries, and downstream effects.
6. **Recovery:** idempotency key, reconciliation query, compensating action, or explicit recovery path.

Prefer explicit domain transitions such as request-join, resolve-matter, and cast-vote over generic mutation endpoints that obscure intent. Keep commodity interactions familiar; reserve bespoke mental models for AREA's society mechanics.

## 4. State and interaction engineering

Every citizen-facing read distinguishes **loading, loaded-empty, loaded-data, partial, stale, and failed**. A failed read is never rendered as an empty society.

Every write follows **idle → pending → committed success | known failure | uncertain outcome**.

- Disable duplicate local submissions while pending, but treat UI disabling as convenience, not a concurrency guarantee.
- Confirm success only after the authoritative write succeeds.
- Keep errors beside the action and provide a useful next step.
- Never expose raw database, provider, stack, or policy errors to citizens. Keep diagnostics in a trusted, privacy-safe channel.
- If a timeout occurs after a write may have committed, reconcile by stable request ID or query resulting state before offering retry.
- Use idempotency keys and database uniqueness/transactions for operations whose duplicate effects matter.
- Optimistic UI is allowed only when rollback/reconciliation is explicit and consequences are low-risk.
- Do not globally flatten domain copy: a cancelled event, rejected join request, closed Wolves matter, and failed AC transfer need different explanations.

## 5. Architecture rules

- Keep one authoritative source for each business rule. UI may display derived values, but must not independently re-implement eligibility or financial policy.
- Treat database constraints, transactions, RLS, grants, and function authorization as application architecture.
- Keep SECURITY DEFINER functions schema-qualified, on a safe search path, narrowly granted, and explicitly authorized.
- Separate browser and server Supabase clients. Never move service-role credentials or privileged operations into client bundles.
- Make cross-domain effects explicit. Critical writes and their ledger/notification/progression effects should be atomic or use a durable retryable outbox-like pattern where atomicity is unavailable.
- Prefer small composable domain modules over a universal abstraction. Extract shared behavior only after identifying stable semantics across real use cases.
- Avoid circular dependencies and hidden global state. Shared UI primitives standardize mechanics, not erase domain meaning.
- Treat migrations as append-only production history. Never rewrite or squash applied migrations for cosmetic cleanup.

## 6. Testing as a confidence ladder

Name tests by the claim they prove:

1. **Static/contract:** source shape, types, validation contracts, routing rules.
2. **Unit:** pure transition logic, formatting, parsing, deterministic helpers.
3. **Database integration:** real PostgreSQL transactions, constraints, grants, RLS, RPC behavior, race conditions.
4. **Service integration:** Supabase Auth/Storage/Realtime or payment provider behavior in an isolated environment.
5. **Journey/browser:** complete citizen flows across routes, cookies, devices, permissions, and refresh.
6. **Production observation:** deployed route health, runtime errors, and carefully scoped real-world behavior.

A lower rung never implies a higher one. Label release evidence with the rung reached. Use disposable identities and rollback-only fixtures; never seed fake activity or use production citizens as test data.

For critical transitions, cover relevant counterexamples: unauthenticated, wrong owner, cross-community, blocked actor, missing/deleted row, duplicate, concurrent, stale session, malformed input, timeout-after-commit, and replay. Avoid combinatorial tests that add no new invariant.

## 7. Change delivery: small surface, whole-system awareness

- Batch related changes into a coherent vertical slice, not a pile of unrelated edits.
- Before touching a shared primitive, inventory every consumer and preserve domain-specific behavior.
- Keep a system map of routes, domain boundaries, shared components, RPCs, migrations, policies, triggers, edge functions, workflows, and deployment paths.
- Use an impact graph: changed rule → callers → dependent data → visible journeys → downstream effects → release gates.
- Prefer reversible changes, additive schema evolution, feature flags only when justified, and explicit rollback/forward-fix instructions.
- Avoid creating a preview for every trivial commit; group work into a reviewed batch while keeping the branch understandable.
- Merge only after the intended preview is READY and required checks pass. Verify production after merge; preview success is not production success.

## 8. Operational quality and observability

- Define healthy outcomes and privacy-safe signals for important domain transitions.
- Capture structured diagnostics with a correlation/request ID.
- Never log passwords, auth tokens, confirmation links, private message bodies, wallet secrets, or unnecessary identity data.
- Track failures, retries, latency, duplicate suppression, and uncertain outcomes for critical paths.
- Set budgets for bundle weight, query count, page latency, and external service usage when measurements show they matter.
- Prefer free and already-included capabilities first. Do not add a paid dependency to avoid a small amount of maintainable engineering.
- Treat rate limits, abuse controls, and data retention as product design, not afterthoughts.

## 9. Product and social-system pre-mortem

Ask how a technically correct change could still harm AREA:
- Does it concentrate power without counterplay?
- Does it reward wealth or class in a way that breaks mobility or dignity?
- Can a group coordinate to harass, exclude, or exploit another citizen?
- Does it create notifications without meaningful agency or destination?
- Does it make conflict easy to start but impossible to close?
- Does it create incentives for fake activity or low-quality invitations?
- Does it leak private membership, identity, wallet, or relationship data?
- Does it add machinery without creating a meaningful reason to participate or return?

If a mechanism changes incentives, model strategic behavior—not only the happy path.

## 10. Definition of done

A material change is done only when its intent, authority, invariants, and affected domains are understood; relevant counterexamples are covered at the appropriate test rung; failure, retry, duplicate, and uncertain outcomes are designed; privacy and authorization are checked; accessibility and mobile states are coherent; migrations and docs match the source of truth; preview checks pass and production is verified after merge; and remaining limitations are named plainly.

**The goal is not maximum process. The goal is maximum coherence per unit of engineering effort.**
