import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8");

test("the first citizen gets a contextual path to establish the first territory", () => {
  assert.match(page, /hasActiveTerritories:boolean\|null=null/);
  assert.match(page, /hasActiveTerritories=activeTerritoryCount===null\?null:activeTerritoryCount>0/);
  assert.match(page, /if\(!activeTerritoryError&&!activeTerritoryCountError&&!activeTerritory&&\(activeTerritoryCount\?\?0\)>0\)redirect\("\/territories"\)/);
  assert.match(page, /hasActiveTerritories===false\s*\?\s*<>[\s\S]*?There is no territory yet\./);
  assert.match(page, /href="\/territories">Found the first territory/);
  assert.match(page, /href="#feed">Make your first mark/);
});

test("territory guidance does not invent citizens, posts, or events", () => {
  assert.doesNotMatch(page, /seeded citizen|sample citizen|demo post|fake activity/i);
});
