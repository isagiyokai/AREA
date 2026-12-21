import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/community-court.tsx", import.meta.url), "utf8");

test("witness-stage controls make clear that closing is a vote, not an instant action", () => {
  assert.match(source, /Vote to send to The Wolves/);
  assert.match(source, /Vote to close/);
  assert.doesNotMatch(source, /"Close the matter"/);
});

test("withdrawal remains available only before the full Wolves hearing", () => {
  assert.match(source, /item\.status==="voting"&&witnessing&&\(currentUserId===item\.reporter_id\|\|currentUserId===item\.offended_user_id\).*withdraw_community_case/);
  assert.match(source, /The witness review has passed\. This case is now before the independent Wolves jury\. It can no longer be withdrawn/);
  assert.match(source, /item\.status==="voting"&&\(currentUserId===item\.reporter_id\|\|currentUserId===item\.offended_user_id\)/);
});
