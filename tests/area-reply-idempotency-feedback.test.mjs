import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const feed=await readFile(new URL("../src/components/feed.tsx",import.meta.url),"utf8");

test("reply submission preserves its server idempotency key while using shared action state",()=>{
 assert.ok(feed.includes('const key="reply:"+postId'));
 assert.ok(feed.includes("replyRequestIdsRef.current[postId]"));
 assert.ok(feed.includes("p_request_id:request.requestId"));
 assert.ok(feed.includes("actions.begin(key"));
 assert.ok(feed.includes("actions.succeed(key"));
 assert.ok(feed.includes('actions.fail(key,error,"Could not confirm your reply. Your draft is preserved'));
 assert.ok(feed.includes('actions.isBusy("reply:"+post.id)'));
 assert.ok(!feed.includes("socialActionLocksRef"));
 assert.ok(!feed.includes("replyBusy"));
});

test("reply refresh failure is represented as confirmed send with a recovery instruction",()=>{
 assert.ok(feed.includes("Your reply was sent. Reopen the conversation to see it."));
 assert.ok(!feed.includes("setErrors(v=>({...v,[postId]:e instanceof Error?e.message"));
 assert.doesNotMatch(feed,/e instanceof Error\?e\.message/);
});
