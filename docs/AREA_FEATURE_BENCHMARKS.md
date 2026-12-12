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
