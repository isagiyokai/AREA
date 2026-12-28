import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [layout,nav] = await Promise.all([
  readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/site-navigation.tsx", import.meta.url), "utf8"),
]);

test("server layout does not convert notification-count failures into zero unread notifications", () => {
  assert.match(layout,/error:unreadError/);
  assert.match(layout,/user&&unreadError \? null/);
  assert.match(layout,/unreadCount=\{unreadCount\}/);
});

test("navigation keeps notification and message counts unknown when their reads fail", () => {
  assert.match(nav,/number\|null/);
  assert.match(nav,/notifications\.error\?null/);
  assert.match(nav,/messages\.error\?null/);
  assert.match(nav,/if\(totalUnread===null\)return/);
});
