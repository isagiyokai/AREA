import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [helper, events, territories, market] = await Promise.all([
  read("../src/lib/area-load-error.ts"),
  read("../src/app/events/page.tsx"),
  read("../src/app/territories/page.tsx"),
  read("../src/app/market/page.tsx"),
]);

test("event calendar keeps expected guests public but pauses state-changing actions when session verification fails", () => {
  assert.match(events, /isExpectedNoSessionError\(authError\)/);
  assert.match(events, /Your session could not be verified/);
  assert.match(events, /loadError=\{loadError\}/);
  assert.match(events, /signedIn=\{!!currentUserId\}/);
});

test("territory access redirects only for a genuinely missing session, not an auth lookup failure", () => {
  assert.match(territories, /throwAreaLoadError\(authError,\"your account session\"\)/);
  assert.match(territories, /if\(!user\)redirect\(\"\/login\"\)/);
  assert.match(helper, /isExpectedNoSessionError/);
});

test("Market does not silently downgrade an unknown session to a guest", () => {
  assert.match(market, /error:authError/);
  assert.match(market, /throwAreaLoadError\(authError,\"your account session\"\)/);
  assert.match(market, /userId=\{user\?\.id\?\?null\}/);
});
