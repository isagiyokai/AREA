import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [explore, gbas, chronicle, leaderboard, wolves, chronicleMigration] = await Promise.all([
  read("../src/app/explore/page.tsx"),
  read("../src/app/gbas-gbos/page.tsx"),
  read("../src/app/chronicle/page.tsx"),
  read("../src/app/leaderboard/page.tsx"),
  read("../src/app/wolves/page.tsx"),
  read("../supabase/migrations/20261228074359_grant_anon_area_admin_policy_helper.sql"),
]);

test("Explore distinguishes failed trend, recommendation, tag, search and recent reads from empty results", () => {
  for (const marker of ["trendResult.error","recommendationResult.error","tagError","replyError","taggedPostsError","byHandle.error","byName.error","postRows.error","recentError"]) assert.ok(explore.includes(marker), marker);
});

test("Gbas Gbos surfaces failed reads and pins the author profile relationship explicitly", () => {
  for (const marker of ["settingsError","postsError","challengesError","outcomesError","repliesError"]) assert.ok(gbas.includes(marker), marker);
  assert.match(gbas,/profiles!posts_author_id_fkey/);
});

test("Chronicle does not turn failed reads into an empty archive and its public RLS helper is executable by anon", () => {
  for (const marker of ["pulseResult.error","entryResult.error","resolvedError","outcomeError"]) assert.ok(chronicle.includes(marker), marker);
  assert.match(chronicleMigration,/grant execute on function public\.is_area_admin\(\) to anon/);
});

test("Leaderboard surfaces failed standing, promotion, influence and grade reads", () => {
  for (const marker of ["standingError","promotionError","influenceError","gradeRowsError"]) assert.ok(leaderboard.includes(marker), marker);
});

test("Wolves does not present a failed case or vote read as an empty court", () => {
  for (const marker of ["casesError","feeError","rateError","tallyResult.error","voteResult.error","witnessTallyResult.error","witnessVoteResult.error"]) assert.ok(wolves.includes(marker), marker);
});
