import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const feed = await readFile(new URL("../src/components/feed.tsx", import.meta.url), "utf8");
const streetMigration = await readFile(new URL("../supabase/migrations/20261212190000_area_street_atomic_polls_and_private_social_reads.sql", import.meta.url), "utf8");
const entryMigration = await readFile(new URL("../supabase/migrations/20261212161200_area_entry_resume_state.sql", import.meta.url), "utf8");

test("poll publishing uses one server transaction and no compensating delete", () => {
  assert.match(feed, /rpc\("publish_area_poll"/);
  assert.doesNotMatch(feed, /from\("post_polls"\)\.insert/);
  assert.doesNotMatch(feed, /from\("poll_options"\)\.insert/);
  assert.match(streetMigration, /security invoker/i);
  assert.match(streetMigration, /insert into public\.posts[\s\S]*?insert into public\.post_polls[\s\S]*?insert into public\.poll_options/i);
  assert.match(streetMigration, /cardinality\(p_options\) < 2[\s\S]*?cardinality\(p_options\) > 4/i);
});

test("poll voting is a single upsert, safe for concurrent first votes", () => {
  assert.match(feed, /from\("poll_votes"\)\.upsert\([\s\S]*?onConflict:"poll_id,user_id"/);
  assert.doesNotMatch(feed, /from\("poll_votes"\)\.update\(\{option_id/);
  assert.doesNotMatch(feed, /from\("poll_votes"\)\.insert\(\{poll_id:poll\.id/);
});

test("interaction hydration is keyed by post IDs, not object identity", () => {
  assert.match(feed, /const feedPostIdsKey=Array\.from\(new Set\(\[\.\.\.posts,\.\.\.followingPosts\]/);
  assert.equal((feed.match(/\},\[feedPostIdsKey,/g) || []).length, 4);
});

test("reopening a thread refreshes replies instead of trusting a stale cache", () => {
  assert.match(feed, /async function toggleThread\(postId:string\)/);
  assert.doesNotMatch(feed, /if\(replies\[postId\]&&loaded\[postId\]\)return/);
});

test("reaction and repost reads inherit post visibility", () => {
  assert.match(streetMigration, /Post reactions follow post visibility/i);
  assert.match(streetMigration, /Post reposts follow post visibility/i);
  assert.match(streetMigration, /exists\s*\(\s*select 1 from public\.posts p\s*where p\.id = post_reactions\.post_id/i);
  assert.match(streetMigration, /exists\s*\(\s*select 1 from public\.posts p\s*where p\.id = post_reposts\.post_id/i);
});

test("entry resume reads starting AC from the citizen's configured tier", () => {
  assert.match(entryMigration, /from public\.area_entry_tiers t[\s\S]*?where t\.tier_key = v_profile\.area_entry_tier/i);
  assert.match(entryMigration, /'starting_ac', v_starting_ac/i);
  assert.doesNotMatch(entryMigration, /when 'lapo' then 5000/i);
});
