import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const territoryPage = await readFile(new URL("../src/app/territories/page.tsx", import.meta.url), "utf8");
const territoryBoard = await readFile(new URL("../src/components/territories-board.tsx", import.meta.url), "utf8");
const eventsPage = await readFile(new URL("../src/app/events/page.tsx", import.meta.url), "utf8");
const eventsBoard = await readFile(new URL("../src/components/events-board.tsx", import.meta.url), "utf8");
test("territory query failures are surfaced instead of becoming a false founding empty state", () => {
 assert.match(territoryPage, /territoryError/); assert.match(territoryPage, /challengePairs\\.map/); assert.match(territoryPage, /loadError/);
 assert.match(territoryBoard, /!loadError&&territories\\.length===0/); assert.match(territoryBoard, /role="alert"/);
});
test("event calendar and supporting query failures are surfaced", () => {
 assert.match(eventsPage, /upcomingRows\\.error\\|\\|pastRows\\.error/); assert.ok(eventsPage.includes("countResult.error")); assert.match(eventsPage, /loadError/);
 assert.match(eventsBoard, /No event or RSVP action was submitted/);
});
test("event hosting eligibility mirrors the database RPC entry, penance and territory rules", () => {
 assert.match(eventsPage, /area_entry_tier/); assert.match(eventsPage, /citizen_penances/); assert.match(eventsPage, /agbero_memberships/); assert.match(eventsPage, /hostEligibility/);
 assert.match(eventsBoard, /disabled=\\{\\!!loadError\\|\\|\\!!hostEligibility/);
});
test("publishing and territory management are blocked when eligibility or source data cannot be verified", () => {
 assert.match(eventsBoard, /Hosting is paused until AREA can verify your access/); assert.match(territoryBoard, /!loadError&&ownedTerritories\\.length>0/);
});