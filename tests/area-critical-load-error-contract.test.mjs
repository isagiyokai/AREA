import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [helper, account, wallet, bookmarks, messages] = await Promise.all([
  read("../src/lib/area-load-error.ts"),
  read("../src/app/account/page.tsx"),
  read("../src/app/wallet/page.tsx"),
  read("../src/app/bookmarks/page.tsx"),
  read("../src/app/messages/page.tsx"),
]);

test("the shared load-error helper never converts a failed query into an empty state", () => {
  assert.match(helper, /isExpectedNoSessionError/);
  assert.match(helper, /if \(!error \|\| isExpectedNoSessionError\(error\)\) return/);
  assert.match(helper, /throw new Error/);
  assert.match(helper, /Refresh to try again/);
});

test("account fails visibly when identity, profile, notifications or preferences cannot load", () => {
  assert.match(account, /throwAreaLoadError\(authError,"your account session"\)/);
  assert.match(account, /throwAreaLoadError\(profileError,"your citizen profile"\)/);
  assert.match(account, /throwAreaLoadError\(notificationsError,"your notifications"\)/);
  assert.match(account, /throwAreaLoadError\(preferencesError,"your notification preferences"\)/);
});

test("wallet never presents an unavailable balance as a real empty wallet", () => {
  assert.match(wallet, /throwAreaLoadError\(error,"your AC wallet"\)/);
});

test("bookmarks fail closed on block-list and saved-post query errors", () => {
  assert.match(bookmarks, /getAreaBlockedUserIds\(supabase,user\.id\)/);
  assert.match(bookmarks, /throwAreaLoadError\(blockList\.error,"your block settings"\)/);
  assert.match(bookmarks, /throwAreaLoadError\(bookmarksError,"your saved posts"\)/);
});

test("private inbox errors are not presented as an empty inbox", () => {
  assert.match(messages, /throwAreaLoadError\(messagesError,"your private conversations"\)/);
  assert.match(messages, /throwAreaLoadError\(profilesError,"conversation participants"\)/);
});
