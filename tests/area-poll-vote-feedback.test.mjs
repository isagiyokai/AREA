import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261224133112_poll_vote_atomic_counts.sql", import.meta.url), "utf8");
const feed = await readFile(new URL("../src/components/feed.tsx", import.meta.url), "utf8");

test("votes use a single authenticated RLS-preserving RPC and cannot rewrite voter identity", () => {
  assert.ok(migration.includes("security invoker"));
  assert.ok(migration.includes("auth.uid()"));
  assert.ok(migration.includes("on conflict (poll_id, user_id)"));
  assert.ok(migration.includes("do update set option_id = excluded.option_id"));
  assert.ok(migration.includes("revoke update on table public.poll_votes from authenticated"));
  assert.ok(migration.includes("grant update (option_id) on table public.poll_votes to authenticated"));
  assert.ok(migration.includes("grant execute on function public.cast_area_poll_vote(uuid, uuid) to authenticated"));
  assert.ok(!migration.includes("p_user_id"));
});

test("the vote operation returns authoritative per-option and total counts under caller RLS", () => {
  assert.ok(migration.includes("returns table("));
  assert.ok(migration.includes("vote_count bigint"));
  assert.ok(migration.includes("total_votes bigint"));
  assert.ok(migration.includes("from public.poll_options o"));
  assert.ok(migration.includes("from public.poll_votes all_votes"));
  assert.ok(migration.includes("mine.user_id = v_user"));
});

test("the feed optimistically updates a poll, confirms it from the database and prevents duplicate clicks", () => {
  assert.ok(feed.includes('rpc("cast_area_poll_vote"'));
  assert.ok(!feed.includes('.from("poll_votes").upsert'));
  assert.ok(feed.includes('const key="poll:"+postId'));
  assert.ok(feed.includes("actions.begin(key"));
  assert.ok(feed.includes("actions.succeed(key"));
  assert.ok(feed.includes("actions.fail(key"));
  assert.ok(feed.includes("optimisticCounts"));
  assert.ok(feed.includes("Number(row.vote_count)"));
  assert.ok(feed.includes("Number(first.total_votes)"));
});

test("poll controls announce their selected state, saving state and failures beside the poll", () => {
  assert.ok(feed.includes("aria-pressed={poll.mine===option.id}"));
  assert.ok(feed.includes('disabled={closed||!signedIn||actions.isBusy("poll:"+post.id)}'));
  assert.ok(feed.includes('actions.isBusy("poll:"+post.id)?"Recording vote…"'));
  assert.ok(feed.includes('actions.states["poll:"+post.id]&&<AreaActionFeedback'));
  assert.ok(feed.includes('<p className="error" role="alert">{pollError}</p>'));
});
