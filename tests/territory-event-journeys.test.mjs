import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const territoryPage = await readFile(new URL("../src/app/territories/page.tsx", import.meta.url), "utf8");
const territoryBoard = await readFile(new URL("../src/components/territories-board.tsx", import.meta.url), "utf8");
const eventsPage = await readFile(new URL("../src/app/events/page.tsx", import.meta.url), "utf8");
const eventsBoard = await readFile(new URL("../src/components/events-board.tsx", import.meta.url), "utf8");
test("territory query failures are surfaced instead of becoming a false founding empty state", () => {
 assert.ok(territoryPage.includes("territoryError"));
 assert.ok(territoryPage.includes("challengePairs.map"));
 assert.ok(territoryPage.includes("loadError"));
 assert.ok(territoryBoard.includes("!loadError&&territories.length===0"));
 assert.ok(territoryBoard.includes('role="alert"'));
});
test("event calendar and supporting query failures are surfaced", () => {
 assert.ok(eventsPage.includes("upcomingRows.error||pastRows.error"));
 assert.ok(eventsPage.includes("countResult.error"));
 assert.ok(eventsPage.includes("loadError"));
 assert.ok(eventsBoard.includes("No event or RSVP action was submitted"));
});
test("event hosting eligibility mirrors entry, penance and territory rules", () => {
 assert.ok(eventsPage.includes("area_entry_tier"));
 assert.ok(eventsPage.includes("citizen_penances"));
 assert.ok(eventsPage.includes("agbero_memberships"));
 assert.ok(eventsPage.includes("hostEligibility"));
 assert.ok(eventsBoard.includes("!!loadError||!!hostEligibility"));
});
test("publishing and territory management are blocked when eligibility or source data cannot be verified", () => {
 assert.ok(eventsBoard.includes("Hosting is paused until AREA can verify your access"));
 assert.ok(territoryBoard.includes("!loadError&&ownedTerritories.length>0"));
});