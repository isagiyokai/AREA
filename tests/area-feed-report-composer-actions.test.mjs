import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const feed=await readFile(new URL("../src/components/feed.tsx",import.meta.url),"utf8");

test("post and poll composer uses shared pending state and verifies the session before writes",()=>{
 assert.ok(feed.includes('const key="composer:publish"'));
 assert.ok(feed.includes("actions.begin(key"));
 assert.ok(feed.includes("error:authError"));
 assert.ok(feed.includes('actions.succeed(key,"Your poll was created. Refresh your feed to see it.")'));
 assert.ok(feed.includes('actions.states["composer:publish"]'));
 assert.ok(!feed.includes("setBusy(true)"));
 assert.match(feed,/disabled=\{feedUnavailable\|\|actions\.isBusy\("composer:publish"\)\}/);
 assert.match(feed,/actions\.reset\("composer:publish"\)/);
});

test("post and reply reports have independent keys, safe feedback and repeat suppression",()=>{
 assert.ok(feed.includes('const key="report:post:"+postId'));
 assert.ok(feed.includes('const key="report:reply:"+replyId'));
 assert.ok(feed.includes('actions.isBusy("report:post:"+post.id)'));
 assert.ok(feed.includes('actions.isBusy("report:reply:"+r.id)'));
 assert.ok(feed.includes("Your report has entered community witness review."));
 assert.ok(!feed.includes("reportBusy"));
 assert.ok(!feed.includes("reportMessage"));
 assert.ok(!feed.includes("replyReportMessage"));
 assert.ok(feed.includes('disabled={actions.isBusy("report:post:"+post.id)} onClick={()=>setReportPost(null)}'));
 assert.ok(feed.includes('disabled={actions.isBusy("report:reply:"+r.id)} onClick={()=>setReportReply(null)}'));
});
