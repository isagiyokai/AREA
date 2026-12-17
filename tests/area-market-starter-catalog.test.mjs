import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const market = await readFile(new URL("../src/components/area-market.tsx", import.meta.url), "utf8");
const profile = await readFile(new URL("../src/app/u/[username]/page.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/patches/area_market_starter_cosmetics.sql", import.meta.url), "utf8");

test("starter cosmetics give every class an affordable first market purchase", () => {
  assert.match(migration, /'small-change'.*'profile_stamp', 5/s);
  assert.match(migration, /'market-tag'.*'nameplate', 500/s);
  assert.match(migration, /'concrete-line'.*'profile_frame', 1000/s);
  assert.match(migration, /'night-route'.*'profile_backdrop', 2500/s);
  assert.match(migration, /on conflict \(slug\) do update/i);
});

test("market cards preview the exact cosmetic and identify low-cost first marks", () => {
  assert.match(market, /"market-item "\+item\.category\+" market-"\+item\.slug/);
  assert.match(market, /item\.price_ac<=1000&&<small className="market-starter-tag">FIRST MARK \/ OPEN ACCESS/);
  assert.match(market, /first mark starts at 5 AC/);
});

test("sub-naira reference values retain two decimal places", () => {
  assert.match(market, /minimumFractionDigits:n>0&&n<1\?2:0/);
  assert.match(market, /fmtNairaReference\(price\/acPerNgn\)/);
});

test("new cosmetics are applied to actual citizen profiles", () => {
  assert.match(profile, /cosmetic-"\+item\.slug/);
  assert.match(css, /cosmetic-small-change/);
  assert.match(css, /cosmetic-market-tag/);
  assert.match(css, /cosmetic-concrete-line/);
  assert.match(css, /cosmetic-night-route/);
});

test("market items are cosmetic only and cannot alter social power", () => {
  assert.match(migration, /visual only; they do not change influence, votes, privileges or grade progression/);
  assert.doesNotMatch(migration, /area_class|area_grade|wallet_balance|influence_points|standing_points/i);
});
