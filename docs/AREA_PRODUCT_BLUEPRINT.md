# AREA Product Blueprint
**Working product specification · 12 December 2026**

This document is the product-level source of truth for the next AREA build phase. It describes the intended experience before prescribing individual implementation tasks. Existing systems are retained unless this document explicitly changes their role.

## 1. Product thesis

AREA is a living Nigerian digital society built from real human behaviour.

It is not simply a Nigerian Twitter clone, and it is not a conventional game with missions layered over a social feed. People enter with different circumstances, develop identities and reputations, form alliances and rivalries, build communities, negotiate resources and influence, and create a shared history through their actions.

AREA does not manufacture drama. It creates conditions in which curiosity, connection, disagreement, cooperation and consequence can produce stories naturally.

**Core principle:** the society itself is the game.

## 2. The experience loop

1. **Curiosity** — something happening in the Street gives a person a reason to look.
2. **Connection** — they recognise a voice, person, group, place or concern worth engaging with.
3. **Participation** — they post, reply, vote, react, join, build or challenge.
4. **Consequence** — participation changes relationships, reputation, resources, community conditions or public understanding.
5. **Memory** — the Chronicle and citizens' histories make events matter beyond the moment.
6. **Return** — people come back because something they care about has changed, or because their presence can change what happens next.

Every feature must strengthen at least one part of this loop. Features that do not strengthen it should not be expanded merely because they are technically possible.

## 3. Product priorities

### P0 — Reliable Street
Posting, polls, replies, reactions, quotes, reposts, bookmarks and conversation loading must work consistently on mobile and desktop. Failure states must explain what happened and preserve drafts where possible.

### P1 — Social density
A new citizen should quickly find a conversation worth joining and at least one person or community worth following. The goal is meaningful participation, not empty feed volume or synthetic activity.

### P2 — Identity and belonging
Class, grade, innate ability, reputation, relationships, communities and territories should create different experiences without reducing a person to a label.

### P3 — Consequences
Gbas Gbos, Wolves and Chronicle should connect to ordinary social activity. They are mechanisms through which events can escalate, be judged, resolved and remembered—not isolated destinations competing for attention.

### P4 — Return and organic growth
Citizens should have reasons to return, invite others and care about the society's future. Measure real behaviour rather than registrations alone.

## 4. Citizen entry: the new agreement

### Account creation
- Signup collects only the information needed to create an account: display name, username, email and password.
- Existing email confirmation, password recovery and waitlist behaviour remain.
- Account creation does not ask a person to buy or select a class.
- Payments are not part of initial admission.
- Admin access remains separate from ordinary citizen entry.

### The entry ritual
1. **Instinct survey:** a very short sequence of simple, immediate questions. Target approximately ten seconds in total. The questions are for a playful private instinct profile, not a diagnosis or a measure of worth.
2. **Timeout behaviour:** unanswered questions may advance or be skipped. A person is never punished, blocked or assigned a different class because they skipped or timed out.
3. **Reflection question:** one final question deliberately invites a moment of thought. Its answer determines the person's innate-ability family.
4. **Awakening:** the ability is revealed privately to its owner. It is not shown on the public profile or exposed through public queries.
5. **The draw:** a fair, independent six-sided dice roll determines starting class. The survey and ability answer must not influence the roll.
6. **Class reveal:** faces 1–2 = Slums, 3–4 = Lapo, 5–6 = Nepo. Each class therefore has exactly one-third probability. The server is authoritative; the interface may animate the result but may not choose or alter it.
7. **First handoff:** the citizen is taken through the existing territory-entry gate when an active territory exists, then into the Street. The entry explanation must state the actual costs and owner-controlled obligations plainly.

### Class and ability are independent
- Starting class is circumstance, not character or human worth.
- The ability belongs to the individual, not the class.
- Every class has the same access to the full ability pool and the same probability of each ability and potency.
- A Slums citizen may receive a rare or exceptionally powerful ability. A Nepo citizen may receive a modest one.
- No hidden class-based ability weighting, population correction or rerolling.
- Ability effects must have understandable conditions, limits and counterplay. A powerful ability can create a high ceiling without guaranteeing victory.
- Ability ownership and effects are private by default. Other citizens may infer something from behaviour, but the system must not publish the ability label.

### Initial grades
The intended base grades are:
- Slums — Street Rookie
- Lapo — Hustler
- Nepo — Baby

Existing grade progression and class names remain intact unless separately redesigned.

### Starting resources: decision required before migration
The old paid-entry model associates Slums with 0 AC, Lapo entry with 5,000 AC (and a higher Lapo grade with 10,000 AC), and Nepo entry with 25,000 AC. These amounts were designed alongside payment and purchased grades. They must not be copied into the random-entry system without an explicit economy decision.

Before implementation, decide whether the random class grants:
- the old class-linked starting balances as free circumstance grants;
- equal starting balances with class-specific non-cash privileges; or
- a redesigned set of starting resources.

Do not charge for a starting class. Do not silently change existing citizens' balances or grades.

## 5. Fairness, balance and chance

Balance is a property of the society's rules and interactions, not a hidden adjustment to an individual's dice result.

- The class draw is uniform and independent.
- The ability draw is independent of class.
- The system must not secretly change odds to fill underrepresented classes.
- Class advantages, ability effects, community power, economic access and social influence should counterbalance one another through visible, understandable rules.
- No single resource should automatically buy reputation, votes, trust or authority.
- No class or ability should permanently lock a citizen out of meaningful participation or progression.
- Observe population distribution during beta; do not manipulate it to make a dashboard look balanced.

## 6. Ideal information architecture

### The Street — the front door
The central experience: live conversations, replies, polls, reactions and threads. The first screen should answer three questions quickly: what is happening, where can I participate, and what can I do next?

### Explore — discovery
Find topics, citizens, communities and emerging conversations. Discovery should help people find each other, not become a disconnected content catalogue.

### Society — belonging and local structure
A coherent home for communities, territories, the Commons and events. These systems should feel like parts of one society.

### Gbas Gbos — public disagreement
A structured public callout and escalation system. It should attach to conversations and preserve boundaries, choice and counterplay.

### Wolves — community accountability
A structured process for reports, witness review, judgment, penance and forgiveness. It should protect citizens without becoming a spectacle or a substitute for ordinary moderation.

### Living Chronicle — shared memory
The public record of chapters, clues, decisions and outcomes. It should preserve real citizen and owner-published history; never seed fake events or fabricate outcomes.

### Citizen profile — identity and relationships
Public identity should show class, grade, biography and public activity as appropriate. Innate ability remains private. Relationships and reputation should emerge from activity, not from a single score.

### Wallet and Market — supporting economy
AC is an internal participation resource, not a measure of human worth and not withdrawable cash. Gifting and meaningful economic choices can remain. Monetisation is deferred until the society has demonstrated real value and retention. Payment infrastructure may remain dormant; paid class admission is removed from the intended entry experience.

### Status Window — quick access
A compact, accessible launcher for personal status and active controls. It must not become a competing dashboard or obscure the main experience.

### Owner console
The private owner route remains /fsocietyelliot. Owner tools support the society and beta operations without leaking into ordinary citizen navigation.

## 7. First ten minutes

The intended first session is:

1. Create an account and confirm email if required.
2. Complete or skip the short instinct survey.
3. Answer the reflection question and privately receive an innate ability.
4. Roll the fair dice and receive a starting class.
5. Understand the class and starting circumstances without a purchase prompt.
6. Review any active territory's stamp duty, recharge and non-cash obligation rules before entry.
7. Reach the Street.
8. Find one active conversation and make one meaningful contribution.
9. Discover one citizen or community worth returning to.

Do not force a new citizen to learn every AREA system before they can participate. The first session should introduce only what is immediately relevant.

## 8. Existing systems and their jobs

| System | Job in the society |
|---|---|
| Street / Feed | Everyday interaction and discovery |
| Classes and grades | Starting circumstance and progression |
| Innate abilities | Individual asymmetry and counterweight |
| AC economy | Resource choices, exchange and gifting |
| Territories / Agbero | Place, obligation and local power |
| Communities | Belonging, coordination and collective identity |
| Gbas Gbos | Structured conflict and escalation |
| Wolves | Accountability and restoration |
| Chronicle | Public memory and collective decisions |
| Notifications | Bring citizens back to relevant developments |
| Waitlist | Protect capacity without crashing signup |
| Status Window | Fast access without navigation clutter |

The systems should connect through real activity. Avoid creating a second set of artificial quests, streaks or badges just to make the app appear gamified.

## 9. Product and engineering guardrails

- Preserve existing citizens, balances, class assignments, relationships, posts and history.
- New entry rules apply to new or genuinely incomplete accounts only; never reroll existing citizens.
- Keep abilities in private storage and expose only the authenticated owner's result through a narrowly scoped operation.
- Make the class draw server-authoritative, one-time and auditable.
- Do not use user-editable auth metadata for authorization.
- Keep payment credentials and service-role keys server-side.
- Preserve RLS and least-privilege access when adding tables or RPCs.
- No synthetic posts, users, votes, communities or activity in production.
- Do not deploy incomplete onboarding to production. Use a preview branch, inspect the flow and verify the build first.
- Bundle related changes to avoid unnecessary deployments.
- Keep the current dry visual language: readable, alive, practical and mobile-first; no liquid-glass redesign.

## 10. Work backwards from the ideal product

### Phase A — Entry and first-session correction
Audit and correct signup, email confirmation, waitlist, entry gating, class assignment, ability privacy, territory handoff and first Street arrival. Preserve existing citizens. Remove paid class selection from the new entry flow.

### Phase B — Ideal AREA scaffold
Establish the page hierarchy, primary navigation, Street layout, citizen identity surfaces, Society hub, consequence destinations and Status Window relationships. Make the intended experience visible before expanding mechanics.

### Phase C — Reliability
Test every core interaction end-to-end: post, poll, vote, reply, reaction, quote, repost, bookmark, follow, notification and navigation. Prioritise mobile.

### Phase D — Social density
Improve discovery, conversation prompts, first meaningful action, citizen follow-through and community entry. Use real beta behaviour to identify friction.

### Phase E — Connected society
Connect territories, communities, Gbas Gbos, Wolves, Chronicle, reputation and the economy around actual citizen actions. Add no new subsystem unless it strengthens the loop.

### Phase F — Organic beta
Invite a small real cohort, observe activation, multi-person threads, return behaviour, community formation and organic invitations. No fake activity.

### Phase G — Hardening and monetisation
After the product proves it can hold attention, complete security hardening, payment verification, abuse testing, operational controls and any monetisation decision.

## 11. Success measures

Track:
- signup-to-first-meaningful-action conversion;
- time to first post or reply;
- percentage of threads with multiple participants;
- replies per multi-participant thread;
- day 2–7 return among eligible new citizens;
- citizens who follow, join or return to a community;
- genuine invitations and referred signups (only when measurable);
- interaction failures by device and route.

Registration count alone is not product-market validation. Thirty people who care enough to participate are more informative than hundreds of inactive accounts.

## 12. Entry decisions now encoded

- Class is assigned by one server-side six-sided roll: 1–2 Slums, 3–4 Lapo, 5–6 Nepo. The instinct survey and innate ability do not influence the roll.
- Every class entry is free. Starting grants are Slums 0 AC, Lapo 5,000 AC, and Nepo 25,000 AC.
- Starting grades are Street Rookie, Hustler and Baby respectively.
- Slums citizens receive one private first-day chance encounter. The reward is independently drawn: 80% chance of 5 AC, 15% chance of 500 AC, and 5% chance of 1,000 AC. It is recorded and credited once; no class or ability changes its odds.
- The short instinct survey is three quick, non-diagnostic questions. The final reflective choice determines a private innate ability family. Survey answers and ability are not used to influence class odds.
- The first ability families are Iron Will, Pattern Sight, Human Thread and Adaptation. Their detailed active mechanics, limits and counterplay remain a separate balancing pass.

## 13. Remaining product decisions

1. Define the concrete in-product effects, costs, limits and counterplay for each innate ability before activating them in competitive systems.
2. Decide how the first territory handoff works when an active territory exists, without leaving a new citizen dependent on an unavailable owner.
3. Validate the first-session sequence with real citizens and revise based on observed behaviour.

The reset of the existing eight accounts is a separate operational action. It must preserve global economy configuration while removing the old citizens and their user-generated society state.
