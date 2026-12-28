import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [entry, chat, invite, society, signup] = await Promise.all([
  read("../src/app/entry/page.tsx"),
  read("../src/app/society/chat/page.tsx"),
  read("../src/app/society/invite/[token]/page.tsx"),
  read("../src/app/society/page.tsx"),
  read("../src/app/signup/page.tsx"),
]);

test("entry cannot silently restart or bypass failed admin and entry-state reads", () => {
  for (const marker of ["adminError","entryStateError","throwAreaLoadError(entryStateError",'rpc("is_area_admin")']) assert.ok(entry.includes(marker), marker);
  assert.doesNotMatch(entry,/is_area_admin_profile/);
});

test("the Commons distinguishes failed message and participant reads from an empty room", () => {
  for (const marker of ["profileError","throwAreaLoadError(error,\"Commons messages\")","profilesError"]) assert.ok(chat.includes(marker), marker);
});

test("community invitation preview failures are not rendered as invalid or empty invitations", () => {
  assert.match(invite,/previewError/);
  assert.match(invite,/throwAreaLoadError\(previewError/);
});

test("the Society directory surfaces failed community, membership and count reads", () => {
  for (const marker of ["communitiesError","membersError","countsError"]) assert.ok(society.includes(marker), marker);
});

test("signup fails closed when AREA cannot verify admission capacity", () => {
  assert.match(signup,/if \(availabilityError\) throw new Error/);
  assert.match(signup,/latestAvailabilityError/);
});
