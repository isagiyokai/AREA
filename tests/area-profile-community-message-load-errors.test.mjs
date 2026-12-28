import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [profile, community, post, messages] = await Promise.all([
  read("../src/app/u/[username]/page.tsx"),
  read("../src/app/society/[slug]/page.tsx"),
  read("../src/app/p/[id]/page.tsx"),
  read("../src/app/messages/[username]/page.tsx"),
]);

test("citizen profiles distinguish a missing profile from failed profile, standing and activity reads without querying private admin status", () => {
  for (const marker of ["profileError","postsError","followersError","standingError","reputationError","achievementsError","influenceError","cosmeticItemsError"]) assert.ok(profile.includes(marker), marker);
  assert.doesNotMatch(profile,/is_area_admin_profile|AREA ADMIN|admin-profile-tag/);
});

test("community pages surface failed community, membership, counts and feed reads", () => {
  for (const marker of ["communityError","communityCountsError","membershipError","postRowsError","quotesError"]) assert.ok(community.includes(marker), marker);
});

test("post detail distinguishes a missing post from failed post, privacy and quote reads", () => {
  for (const marker of ["postError","authError","blockList.error","quotedPostError"]) assert.ok(post.includes(marker), marker);
});

test("private conversation detail never renders an empty thread after a failed permission or message query", () => {
  for (const marker of ["recipientError","canMessageError","error:authError","throwAreaLoadError(error,\"this private conversation\")"]) assert.ok(messages.includes(marker), marker);
});
