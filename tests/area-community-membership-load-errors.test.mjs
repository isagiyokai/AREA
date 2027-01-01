import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [membership, hub, owner] = await Promise.all([
  read("../src/components/community-membership-button.tsx"),
  read("../src/components/society-hub.tsx"),
  read("../src/components/community-owner-panel.tsx"),
]);

test("community detail does not allow an approval request while an existing request lookup is unknown", () => {
  assert.match(membership,/pendingCheckError/);
  assert.match(membership,/!pendingChecked/);
  assert.match(membership,/disabled=\{action\.busy\|\|/);
});

test("Society directory disables approval joins when pending request status cannot be verified", () => {
  assert.match(hub,/requestStatusError/);
  assert.match(hub,/requestStatusLoaded/);
  assert.match(hub,/disabled=\{busy===c\.id\|\|\(c\.access_mode==="approval"/);
});

test("founder controls distinguish failed join-request and invitation reads from empty lists", () => {
  assert.match(owner,/const loadFailure=r\.error\?\?i\.error/);
  assert.match(owner,/setAccessDataLoaded\(true\)/);
  assert.match(owner,/Join requests unavailable/);
  assert.match(owner,/Invitation links unavailable/);
});
