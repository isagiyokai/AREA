import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [admin,economy,agbero,tiers,waitlist] = await Promise.all([
  readFile(new URL("../src/app/fsocietyelliot/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/admin-economy-settings.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/admin-agbero-territory.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/admin-entry-tier-settings.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/admin-signup-waitlist.tsx", import.meta.url), "utf8"),
]);

test("owner access failures are not disguised as an unauthorized 404", () => {
  assert.match(admin,/throwAreaLoadError\(authError,"owner access"\)/);
  assert.match(admin,/if\(allowed!==true\)notFound\(\)/);
  assert.match(admin,/sessionError/);
});

test("the owner overview and treasury analytics cannot silently render zeros after RPC failures", () => {
  for (const marker of ["throwAreaLoadError(error,\"the AREA owner overview\")","treasuryError","economyAnalyticsError"]) assert.ok(admin.includes(marker), marker);
});

test("charter and Chronicle administration lists surface every failed supporting read", () => {
  for (const marker of ["charterApplicationsError","chronicleTerritoriesError","chronicleFollowupsError","resolvedCluesError","closedDecisionsError","recordedOutcomesError","pendingEntriesError","charterProfilesError"]) assert.ok(admin.includes(marker), marker);
});

test("admin configuration cannot be edited using fallback values after failed settings reads", () => {
  assert.match(economy,/if\(!loaded\)/);
  assert.match(economy,/disabled=\{!loaded/);
  assert.match(agbero,/dutyLoaded/);
  assert.match(agbero,/disabled=\{busy\|\|!dutyLoaded/);
  assert.match(tiers,/if\(rateError\)throw rateError/);
  assert.match(waitlist,/if\(!loaded\)/);
  assert.match(waitlist,/disabled=\{busy\|\|!loaded/);
});
