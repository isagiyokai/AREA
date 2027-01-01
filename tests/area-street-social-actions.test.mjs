import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const feed=await readFile(new URL("../src/components/feed.tsx",import.meta.url),"utf8");

test("reaction, repost and bookmark actions use per-post locks and reconcile uncertain writes",()=>{
 for(const key of ["reaction:","repost:","bookmark:"])assert.ok(feed.includes('const key="'+key+'"'));
 assert.ok(feed.includes(".maybeSingle()"));
 assert.ok(feed.includes("Could not confirm your reaction"));
 assert.ok(feed.includes("Could not confirm this repost"));
 assert.ok(feed.includes("Could not confirm this saved-post change"));
 assert.ok(!feed.includes("setReactionError(e instanceof Error"));
 assert.ok(!feed.includes("setRepostError(e instanceof Error"));
 assert.ok(!feed.includes("setBookmarkError(e instanceof Error"));
});

test("share and Commons actions have separate pending states and preserve private-community boundaries",()=>{
 assert.ok(feed.includes('const key="share:"+postId'));
 assert.ok(feed.includes('const key="commons:"+post.id'));
 assert.ok(feed.includes("error:authError"));
 assert.ok(feed.includes("Community-only conversations cannot be shared into the public Commons."));
 assert.ok(feed.includes('actions.states["reaction:"+post.id]'));
 assert.ok(feed.includes('actions.states["commons:"+post.id]'));
 assert.ok(!feed.includes("commonsShareBusy"));
});
