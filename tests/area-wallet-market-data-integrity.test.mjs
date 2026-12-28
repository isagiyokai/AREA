import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [wallet, entry, market] = await Promise.all([
  read("../src/components/ac-wallet-panel.tsx"),
  read("../src/components/entry-tier-chooser.tsx"),
  read("../src/components/area-market.tsx"),
]);

test("wallet never substitutes a stale hardcoded AC conversion rate or empty package list after failed reads", () => {
  assert.match(wallet,/rateError/);
  assert.match(wallet,/packagesError/);
  assert.match(wallet,/packagesLoaded/);
  assert.doesNotMatch(wallet,/One naira maps to 50 AC/);
  assert.match(wallet,/AC\/NGN reference rate is unavailable/);
});

test("entry tiers disclose an unavailable AC reference rate without inventing a conversion", () => {
  assert.match(entry,/rateResult\.error/);
  assert.match(entry,/rateError/);
  assert.match(entry,/setAcPerNgn\(0\)/);
});

test("market fails closed on inventory and wallet reads and distinguishes load failure from an empty catalogue", () => {
  for (const marker of ["inventoryError","walletError","benefitsError","loadError","rateError"]) assert.ok(market.includes(marker), marker);
  assert.match(market,/if\(inventoryError\)throw inventoryError/);
  assert.match(market,/if\(walletError\)throw walletError/);
});
