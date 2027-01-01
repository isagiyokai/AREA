import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [helper, home, explore, gbas, board, community, post, feed] = await Promise.all([
  read("../src/lib/area-blocks.ts"),
  read("../src/app/page.tsx"),
  read("../src/app/explore/page.tsx"),
  read("../src/app/gbas-gbos/page.tsx"),
  read("../src/components/gbas-gbos-board.tsx"),
  read("../src/app/society/[slug]/page.tsx"),
  read("../src/app/p/[id]/page.tsx"),
  read("../src/components/feed.tsx"),
]);

test("block-list reads have one shared fail-closed implementation", () => {
  assert.match(helper, /from\("user_blocks"\)/);
  assert.match(helper, /error \? \[\] :/);
  assert.match(home, /getAreaBlockedUserIds\(supabase,user\.id\)/);
  assert.match(gbas, /getAreaBlockedUserIds\(supabase,user\.id\)/);
  assert.match(community, /getAreaBlockedUserIds\(supabase,userId\)/);
  assert.match(post, /getAreaBlockedUserIds\(supabase,user\.id\)/);
  assert.match(explore, /getAreaBlockedUserIds\(supabase,user\.id\)/);
});

test("Gbas Gbos does not show a false empty yard or allow publishing when block state fails", () => {
  assert.match(gbas, /if\(!blockReadFailed\)\{/);
  assert.match(gbas, /initialLoadError=\{blockReadFailed\?/);
  assert.match(board, /disabled=\{!!initialLoadError\}/);
  assert.match(board, /We couldn't verify your block settings/);
});

test("community and post detail surfaces fail closed when block preferences cannot be read", () => {
  assert.match(community, /feedUnavailable=\{blockReadFailed\}/);
  assert.match(community, /loadFallback=\{!blockReadFailed\}/);
  assert.match(post, /getAreaBlockedUserIds\(supabase,user\.id\);throwAreaLoadError\(blockList\.error/);
});

test("Explore filters blocked citizens and posts, and hides results on block-list failure", () => {
  assert.match(explore, /filter\(post=>!blockedUserIds\.includes\(post\.author_id\)\)/);
  assert.match(explore, /filter\(citizen=>!blockedUserIds\.includes\(citizen\.id\)\)/);
  assert.match(explore, /if\(!blockReadFailed\)\{/);
  assert.match(explore, /people and posts are hidden for now/);
  assert.match(home, /if\(authError&&!isExpectedNoSessionError\(authError\)\)\{blockReadFailed=true/);
  assert.match(explore, /if\(authError&&!isExpectedNoSessionError\(authError\)\)blockReadFailed=true/);
  assert.match(gbas, /if\(authError&&!isExpectedNoSessionError\(authError\)\)blockReadFailed=true/);
  assert.match(community, /if\(authError&&!isExpectedNoSessionError\(authError\)\)userReadFailed=true/);
  assert.match(post, /if\(authError&&!isExpectedNoSessionError\(authError\)\)throwAreaLoadError/);
});

test("a feed with unverified block settings cannot publish", () => {
  assert.match(feed, /disabled=\{feedUnavailable\|\|actions\.isBusy\("composer:publish"\)\}/);
  assert.match(feed, /disabled=\{feedUnavailable\|\|actions\.isBusy\("composer:publish"\)\|\|!content\.trim\(\)\}/);
});
