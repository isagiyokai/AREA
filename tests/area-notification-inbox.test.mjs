import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const account = await readFile(new URL("../src/app/account/page.tsx", import.meta.url), "utf8");
const inbox = await readFile(new URL("../src/app/notifications/page.tsx", import.meta.url), "utf8");
const readOne = await readFile(new URL("../src/app/notifications/read/route.ts", import.meta.url), "utf8");
const readAll = await readFile(new URL("../src/app/notifications/read-all/route.ts", import.meta.url), "utf8");
const home = await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8");

test("every notification inbox link resolves to the existing postman panel", () => {
  assert.ok(home.includes('href="/notifications"'));
  assert.ok(inbox.includes('redirect("/account#notifications")'));
  assert.ok(account.includes('className="panel account-panel notifications-panel" id="notifications"'));
});

test("mark-read actions return citizens to the inbox, not the top of account", () => {
  assert.ok(readOne.includes('new URL("/account#notifications",request.url)'));
  assert.ok(readAll.includes('new URL("/account#notifications",request.url)'));
});
