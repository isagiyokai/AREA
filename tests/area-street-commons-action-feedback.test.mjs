import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [feed,chat] = await Promise.all([
 read("../src/components/feed.tsx"),
 read("../src/components/society-chat.tsx")
]);

test("Street poll votes use per-poll action locks, authoritative count results and rollback feedback", () => {
 assert.match(feed,/useAreaActionRegistry/);
 assert.match(feed,/const key="poll:"\+postId/);
 assert.match(feed,/cast_area_poll_vote/);
 assert.match(feed,/Your previous selection has been restored/);
 assert.match(feed,/actions\.states\["poll:"\+post\.id\]/);
 assert.doesNotMatch(feed,/pollVoting|setPollVoting/);
});

test("Commons chat send uses shared pending/success/error feedback and checks auth verification errors", () => {
 assert.match(chat,/useAreaActionState/);
 assert.match(chat,/error:authError/);
 assert.match(chat,/action\.begin\(/);
 assert.match(chat,/action\.succeed\(/);
 assert.match(chat,/action\.fail\(reason,"Could not confirm your message/);
 assert.doesNotMatch(chat,/setError\(|setBusy\(/);
});
