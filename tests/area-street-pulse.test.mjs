import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/patches/area_street_pulse.sql", import.meta.url), "utf8");

test("Street Pulse is built from real recent public replies and reactions", () => {
  assert.match(home, /rpc\("get_area_street_pulse"/);
  assert.match(home, /p_post_ids:posts\.map\(post=>post\.id\)/);
  assert.match(home, /LAST 48 HOURS/);
  assert.match(home, /Where the gist is moving/);
  assert.match(home, /Start a conversation worth joining/);
  assert.match(migration, /interval '48 hours'/i);
});

test("Street Pulse links directly to the matching Street post", () => {
  assert.match(home, /href=\{"#post-"\+post\.id\}/);
  assert.match(home, /street-pulse-item/);
});

test("Street Pulse explicitly excludes private and hidden content", () => {
  assert.match(migration, /p\.community_id is null/);
  assert.match(migration, /p\.community_hidden_at is null/);
  assert.match(migration, /r\.community_hidden_at is null/);
  assert.match(migration, /security invoker/i);
  assert.match(migration, /grant execute on function public\.get_area_street_pulse\(uuid\[\], integer\) to anon, authenticated/i);
});

test("Street Pulse is bounded, efficient and uses no paid service", () => {
  assert.match(migration, /cardinality\(p_post_ids\) > 100/);
  assert.match(migration, /least\(greatest\(coalesce\(p_limit, 3\), 1\), 5\)/);
  assert.match(migration, /limit v_limit/i);
  assert.doesNotMatch(migration, /http|net\.|external|service_role/i);
});

test("Street Pulse styling remains lightweight and accessible", () => {
  assert.match(home, /aria-label="Most active public conversations from the last 48 hours"/);
  assert.match(css, /\.street-pulse-block\{display:grid;gap:9px\}/);
  assert.match(css, /\.street-pulse-empty/);
});
