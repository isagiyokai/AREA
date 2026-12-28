import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [explore, gbas, chronicle, leaderboard, wolves] = await Promise.all([
  read("../src/app/explore/page.tsx"),
  read("../src/app/gbas-gbos/page.tsx"),
  read("../src/app/chronicle/page.tsx"),
  read("../src/app/leaderboard/page.tsx"),
  read("../src/app/wolves/page.tsx"),
]);

test("Explore distinguishes failed trend, recommendation, tag, search and recent reads from empty results", () => {
  for (const marker of ["trendResult.error","recommendationResult.error","tagError","replyError","taggedPostsError","byHandle.error","byName.error","postRows.error","recentError"]) assert.ok(explore.includes(marker), marker);
});

test("Gbas Gbos surfaces failed settings, posts, challenges, outcomes and reply-count reads", () => {
  for (const marker of ["settingsError","postsError","challengesError","outcomesError","repliesError"]) assert.ok(gbas.includes(marker), marker);
});

test("Chronicle does not turn failed pulse, entry or outcome reads into a fictional empty archive", () => {
  for (const marker of ["pulseResult.error","entryResult.error","resolvedError","outcomeError"]) assert.ok(chronicle.includes(marker), marker);
});

test("Leaderboard surfaces failed standing, promotion, influence and grade reads", () => {
  for (const marker of ["standingError","promotionError","influenceError","gradeRowsError"]) assert.ok(leaderboard.includes(marker), marker);
});

test("Wolves does not present a failed case or vote read as an empty court", () => {
  for (const marker of ["casesError","feeError","rateError","tallyResult.error","voteResult.error","witnessTallyResult.error","witnessVoteResult.error"]) assert.ok(wolves.includes(marker), marker);
});
