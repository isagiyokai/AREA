import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const feed = await readFile(new URL("../src/components/feed.tsx", import.meta.url), "utf8");
const streetMigration = await readFile(new URL("../supabase/migrations/20261214164755_area_street_atomic_polls_and_private_social_reads.sql", import.meta.url), "utf8");
const migrationNames = await readdir(new URL("../supabase/migrations/", import.meta.url));
const socialPrivacyMigrationName = migrationNames.find((name) => name.endsWith("_area_private_social_reads.sql"));
if (!socialPrivacyMigrationName) throw new Error("Missing independent social privacy migration");
const socialPrivacyMigration = await readFile(new URL(`../supabase/migrations/${socialPrivacyMigrationName}`, import.meta.url), "utf8");
const entryMigration = await readFile(new URL("../supabase/migrations/20261214164745_area_entry_resume_state.sql", import.meta.url), "utf8");
const replyMigration = await readFile(new URL("../supabase/migrations/20261214164801_area_reply_idempotency.sql", import.meta.url), "utf8");

test("poll publishing uses one server transaction and no compensating delete", () => {
  assert.match(feed, /rpc\("publish_area_poll"/);
  assert.doesNotMatch(feed, /from\("post_polls"\)\.insert/);
  assert.doesNotMatch(feed, /from\("poll_options"\)\.insert/);
  assert.match(streetMigration, /security invoker/i);
  assert.match(streetMigration, /insert into public\.posts[\s\S]*?insert into public\.post_polls[\s\S]*?insert into public\.poll_options/i);
  assert.match(streetMigration, /cardinality\(p_options\) < 2[\s\S]*?cardinality\(p_options\) > 4/i);
  assert.doesNotMatch(streetMigration, /Post reactions follow post visibility|Post reposts follow post visibility/i);
});

test("poll voting is a single RLS-aware RPC with authoritative counts", () => {
  assert.match(feed, /rpc\("cast_area_poll_vote"/);
  assert.doesNotMatch(feed, /from\("poll_votes"\)\.upsert/);
  assert.doesNotMatch(feed, /from\("poll_votes"\)\.update\(\{option_id/);
  assert.doesNotMatch(feed, /from\("poll_votes"\)\.insert\(\{poll_id:poll\.id/);
  assert.match(feed, /Number\(row\.vote_count\)/);
  assert.match(feed, /Number\(first\.total_votes\)/);
});

test("interaction hydration is keyed by post IDs, not object identity", () => {
  assert.match(feed, /const feedPostIdsKey=Array\.from\(new Set\(\[\.\.\.posts,\.\.\.followingPosts\]/);
  assert.equal((feed.match(/\},\[feedPostIdsKey,/g) || []).length, 4);
});

test("reopening a thread refreshes replies instead of trusting a stale cache", () => {
  assert.match(feed, /async function toggleThread\(postId:string\)/);
  assert.doesNotMatch(feed, /if\(replies\[postId\]&&loaded\[postId\]\)return/);
});

test("reaction and repost reads inherit parent-post visibility in their independent migration", () => {
  assert.match(socialPrivacyMigration, /Post reactions follow post visibility/i);
  assert.match(socialPrivacyMigration, /Post reposts follow post visibility/i);
  assert.match(socialPrivacyMigration, /exists\s*\([\s\S]*?from public\.posts p[\s\S]*?where p\.id = post_reactions\.post_id/i);
  assert.match(socialPrivacyMigration, /exists\s*\([\s\S]*?from public\.posts p[\s\S]*?where p\.id = post_reposts\.post_id/i);
});

test("entry resume reads starting AC from the citizen's configured tier", () => {
  assert.match(entryMigration, /from public\.area_entry_tiers t[\s\S]*?where t\.tier_key = v_profile\.area_entry_tier/i);
  assert.match(entryMigration, /'starting_ac', v_starting_ac/i);
  assert.doesNotMatch(entryMigration, /when 'lapo' then 5000/i);
});

test("reply retries return one durable row and reject a reused key with different content", () => {
  assert.match(feed, /rpc\("create_area_reply"/);
  assert.match(feed, /replyRequestIdsRef\.current\[postId\]/);
  assert.match(feed, /globalThis\.crypto\.randomUUID\(\)/);
  assert.match(replyMigration, /create unique index[\s\S]*replies_author_client_request_uidx/i);
  assert.match(replyMigration, /on conflict \(author_id,client_request_id\)[\s\S]*do nothing/i);
  assert.match(replyMigration, /security invoker/i);
  assert.match(replyMigration, /already used for different content/i);
});

test("social actions guard in-flight taps and repost/bookmark writes respect unique keys", () => {
  assert.match(feed, /actions\.begin\(key,"Sending your reply/);\n  assert.match(feed, /actions\.isBusy\("reply:"\+post\.id\)/);\n  assert.match(feed, /const key="reaction:"\+postId/);\n  assert.match(feed, /const key="repost:"\+postId/);\n  assert.match(feed, /const key="bookmark:"\+postId/);
  assert.match(feed, /from\("post_reposts"\)\.upsert/);
  assert.match(feed, /from\("post_bookmarks"\)\.upsert/);
  assert.match(feed, /ignoreDuplicates:true/);
});
