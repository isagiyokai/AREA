# AREA feature benchmark: adopt the familiar, differentiate the consequential

This is a design constraint, not a feature wishlist. Before implementing a standard social primitive, compare it with mature platform behaviour and reuse the proven mental model. Avoid rebuilding familiar behaviour under new names unless AREA has a demonstrable reason.

| Primitive | Proven baseline | AREA decision |
|---|---|---|
| Like/reaction | One active reaction per person per post; tap again to remove; switching changes the existing reaction. X documents an active/inactive like toggle. | Keep AREA's vocabulary, but preserve the ordinary toggle mental model. |
| Reply/comment | Replies belong to a parent conversation, remain attributable, and can be revisited in thread context. | Keep the familiar thread model; add request idempotency as reliability plumbing, not a new user-facing feature. |
| Repost | Share the original post with attribution; undo removes the repost, not the source. | Use the familiar repost contract. AREA-specific consequences must be separate and explicit. |
| Bookmark/save | Private save for later, retrievable from a saved-content area; not a public endorsement. | Keep private bookmarks. Do not turn them into public popularity signals by default. |
| Poll | One current vote per participant, with switching/overwriting the current choice supported. | Existing single-choice model is correct; focus on atomic publication and concurrent-safe vote upsert. |
| Notifications | User-controlled categories and clear relevance. | Standard notification preferences are baseline. AREA may add society-specific consequence notices, but avoid duplicating generic engagement notifications. |

## Challenge before adding
1. Is this a standard primitive users already understand from X, Reddit, Instagram, or similar products?
2. Does it solve a real gap, or merely rename a familiar control?
3. Is there an established mental model we can adopt with less learning cost?
4. Does AREA need a different rule because of identity, class, governance, reputation, economy, or consequence?
5. Can the addition be tested against a real user problem and measurable outcome?

If there is no platform-specific reason, adopt the proven baseline and spend effort on speed, accessibility, privacy, consistency, and reliability instead.

## Reference points
- X likes: https://help.x.com/en/using-x/liking-posts-and-moments
- X bookmarks: https://help.x.com/en/using-x/bookmarks
- X reposts: https://help.x.com/en/using-x/repost-faqs
- Reddit voting: https://support.reddithelp.com/hc/en-us/articles/7419626610708-What-are-upvotes-and-downvotes
- Reddit saved posts: https://support.reddithelp.com/hc/en-us/articles/205243605-How-do-I-save-a-post-and-where-does-it-get-saved


## Wider product audit: where to reuse, where to differentiate

This audit separates familiar interaction patterns from AREA's own social systems. "Keep" means the feature has a clear job; it does not mean the current implementation is proven or exempt from testing.

| AREA surface | Practical benchmark to borrow | Product decision | Main failure to guard against |
|---|---|---|---|
| Follow / unfollow | Familiar one-tap relationship control, visible current state, reversible action, block-aware restrictions. | Keep the standard model. AREA's relationship-aware discovery can remain a ranking layer, not a new kind of follow. | Duplicate follows, follow/block races, misleading follower counts, unwanted notifications. |
| Profiles | Clear identity, biography, activity, and relationship context; privacy controls should be understandable. | Keep class and grade as AREA identity, but never let class imply personal worth. Keep innate ability private. | Leaking private ability data, making one score stand in for reputation, exposing blocked users. |
| Direct messages | Familiar inbox/thread model, clear sender and recipient, unread state, delivery/error feedback, block controls. | Keep ordinary messaging ordinary. Do not make every conversation depend on society mechanics. | Messages visible after block, duplicate sends, stale unread counts, no recovery after send failure. |
| Communities | Familiar discover/join/leave/invite/moderation controls and clear access rules. | Keep communities as real belonging and coordination spaces. AREA-specific governance can sit on top of those basics. | Invite-only metadata leaks, ambiguous membership, owner lock-in, moderator overreach. |
| Events / RSVPs | Clear event details, capacity/status, RSVP and cancellation state. | Keep the standard event model; connect an event to territory or community only where it adds context. | Double RSVPs, stale capacity, cancelled events still appearing active. |
| Reports / blocks | Immediate safety controls, clear reporting reasons, private report handling, predictable block effects. | Keep familiar safety affordances. Wolves may add a distinct community-review path, but must not replace urgent moderation or user control. | Treating public voting as proof, retaliatory reports, blocked-content leakage, slow response to serious harm. |
| Notifications | Relevance, category preferences, read/unread state, deep link to the exact event. | Keep standard controls; reserve special notices for meaningful society consequences. | Notification spam, wrong destination, unread state drift, preferences ignored by one trigger. |
| Search / Explore | Search should find known people/content; discovery should explain why something is surfaced and offer useful next actions. | Keep the familiar search mental model. AREA's relationship-aware discovery is a differentiator only if it helps citizens find relevant people and conversations. | Empty results, opaque ranking, repetitive recommendations, discovery that has no path into participation. |
| Wallet / AC / Market | Transparent balance, transaction history, clear price before confirmation, idempotent settlement, reversible/cancellable steps where appropriate. | Keep the internal economy as an AREA system, but never make ordinary social participation paywalled. Keep payments dormant until verification and legal/operational readiness. | Duplicate credits/debits, unclear prices, confusing AC-to-naira framing, pay-to-win reputation or governance. |
| Class / grade / abilities | Familiar onboarding should be short, explain consequences, allow recovery, and never block core participation behind a tutorial. | Keep class asymmetry and private abilities as AREA identity mechanics. Test fairness through outcomes and counterplay, not by copying another platform's status system. | Permanent disadvantage, class-based ability weighting, opaque odds, ability leaks, a long first-session gate. |
| Territories / Agbero | A user should understand entry requirements, obligations, costs, ownership and exit before committing. | Keep place-based obligations if they create meaningful local identity and negotiation. Make obligations explicit and provide a safe route when no owner is available. | Trapping a citizen, hidden debt, owner unavailability, arbitrary fees, participation blocked by stale territory state. |
| Gbas Gbos | Familiar consent, clear stakes, easy exit, anti-harassment boundaries, and a way to report abuse. | Keep structured public disagreement; it is distinctive to AREA. Escalation should create tension without rewarding intimidation or forcing a target to participate. | Paid escalation becoming pay-to-harass, repeated unwanted targeting, unclear exit, no cooling-off or resolution. |
| Wolves / community judgment | Procedural fairness: clear allegation, independent reviewers, conflict checks, evidence boundaries, appeal/review, proportionate outcomes. | Keep community accountability as a differentiator, but it must complement—not replace—safety enforcement. Forgiveness should restore a path forward without erasing the record. | Popularity contests, jury collusion, retaliation, irreversible penalties, public exposure of sensitive reports. |
| Living Chronicle | A timeline should be accurate, attributable, understandable, and link to the underlying decision or discussion. | Keep the Chronicle as AREA's shared memory. Only publish real, verifiable events and outcomes. | Fabricated history, premature outcomes, stale state, confusing draft vs published decisions. |
| Waitlist / capacity | Explain that access is full, preserve the person's place/intent, and make re-entry predictable. | Keep the waitlist as a reliability and trust feature, not a gamified scarcity lever. | Lost queue entries, duplicate entries, false capacity, signup crash. |
| Status Window / navigation | Familiar navigation should be predictable, dismissible, accessible, and never trap the user in an overlay. | Keep the compact status launcher as an AREA visual signature; ordinary links must still navigate directly and close transient UI. | Oversized panels, dead-end controls, overlay staying open after navigation, hidden destinations. |

## Current engineering evidence and release implications

The audit branch currently contains client-side duplicate-tap locks, retry-stable reply request IDs, conflict-safe repost/bookmark writes, atomic poll publication, and a reply idempotency migration. The last two database changes are staged in the branch only; they are not live.

A read-only production inspection on 12 December 2026 found:
- reaction and repost SELECT policies still use `true`, rather than checking parent-post visibility;
- `publish_area_poll` and `create_area_reply` do not exist in production;
- `replies.client_request_id` does not exist in production;
- the latest recorded migration is `20261212180021`;
- the migration history contains two entries named `area_fair_entry_roll_and_slums_encounters`.

Therefore, do not apply the pending Street migrations or merge the audit branch until migration history is reconciled and the private-read policy correction is verified. This is a production privacy/reliability gate, not a reason to rewrite the social primitives.

## Decision rule

For every proposed feature or redesign, record one of three outcomes:

1. **Adopt the familiar pattern** when it reduces learning cost and has no AREA-specific reason to differ.
2. **Keep and improve the AREA mechanic** when it creates meaningful identity, belonging, negotiation, consequence or shared memory.
3. **Pause or remove it** when it adds friction, duplicates an existing path, creates an unfair or unsafe incentive, or cannot be tied to a measurable part of the experience loop.

A feature is not validated because it is novel, shipped, or visually distinctive. It is validated when real citizens understand it, use it voluntarily, and the result improves participation or trust.
