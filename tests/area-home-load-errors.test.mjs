import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const feed = await readFile(new URL("../src/components/feed.tsx", import.meta.url), "utf8");

test("the home Street reports failed data reads instead of disguising them as empty activity", () => {
  assert.match(home, /const loadIssues:string\[\]=\[\]/);
  assert.match(home, /noteLoadIssue\(postError,"Street feed"\)/);
  assert.match(home, /noteLoadIssue\(circleDataError,"Following feed"\)/);
  assert.match(home, /noteLoadIssue\(argumentRows\.error,"active arguments"\)/);
  assert.match(home, /noteLoadIssue\(rsvpError,"your event commitments"\)/);
  assert.match(home, /initialLoadError=loadIssues\.length\?/);
  assert.match(home, /initialLoadError=\{initialLoadError\}/);
});

test("the Street fails closed when it cannot verify a citizen's block list", () => {
  assert.match(home, /const blockList=await getAreaBlockedUserIds\(supabase,user\.id\);if\(blockList\.error\)\{blockReadFailed=true/);
  assert.match(home, /if\(blockReadFailed\)\{posts=\[\];followingPosts=\[\];liveArguments=\[\];openHangouts=\[\];returnEvents=\[\];streetPulse=\[\];\}/);
  assert.match(home, /loadFallback=\{!blockReadFailed\}/);
  assert.match(home, /feedUnavailable=\{blockReadFailed\}/);
  assert.match(feed, /feedUnavailable\?"The Street is paused until we can verify your block list/);
});

test("citizens can see and retry an initial Street data failure", () => {
  assert.match(feed, /initialLoadError\&\&<p className="error" role="alert">/);
  assert.match(feed, /onClick=\{\(\)=>router\.refresh\(\)\}/);
});
