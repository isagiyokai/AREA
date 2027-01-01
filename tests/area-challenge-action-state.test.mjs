import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const feed=await readFile(new URL("../src/components/feed.tsx",import.meta.url),"utf8");

test("challenge lifecycle actions share one per-challenge lock and accessible feedback",()=>{
 assert.ok(feed.includes('const key="challenge:"+challenge.id'));
 assert.ok(feed.includes('actions.isBusy("challenge:"+c.id)'));
 assert.ok(feed.includes('actions.states["challenge:"+c.id]'));
 assert.ok(feed.includes('key="callout:"+target.postId'));
 assert.ok(feed.includes('actions.states["callout:"+post.id]'));
 assert.ok(!feed.includes("challengeBusy"));
 assert.ok(!feed.includes("challengeError"));
});

test("challenge actions verify the actor and preserve invitation expiry and Chronicle closure semantics",()=>{
 assert.ok(feed.includes("error:authError"));
 assert.ok(feed.includes("This invitation has expired. It can no longer be accepted or declined."));
 assert.ok(feed.includes("Concession recorded. The point and outcome are now in the Chronicle."));
 assert.ok(feed.includes("The exchange is closed. No winner was declared; the outcome is in the Chronicle."));
 assert.ok(feed.includes("The exchange is now Full Wahala."));
 assert.ok(feed.includes(".in(\"status\",[\"pending\",\"active\"])"));
 assert.ok(feed.includes('from("argument_escalation_requests")'));
 assert.ok(feed.includes('.eq("requester_id",currentUserId)'));
 assert.ok(feed.includes(".select(\"intensity\")"));
 assert.ok(feed.includes("Could not confirm this escalation. Refresh the conversation and wallet before trying again."));
 assert.ok(!feed.includes("await loadChallenges(challenge.post_id)"));
});
