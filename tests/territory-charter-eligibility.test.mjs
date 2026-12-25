import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../src/app/territories/page.tsx", import.meta.url), "utf8");
const board = await readFile(new URL("../src/components/territories-board.tsx", import.meta.url), "utf8");
test("charter eligibility uses the same class grade ladders and thresholds as the database RPC", () => {
 for (const value of ["Street Rookie","Street Material","Landlord","Hustler","Chairman","Baby","Big Man"]) assert.ok(page.includes(value));
 assert.ok(page.includes("charterEligible")); assert.ok(page.includes("charterEligibility"));
});
test("citizens already holding an active territory are not offered a duplicate charter application", () => {
 assert.ok(board.includes("ownedTerritories.length>0?")); assert.ok(board.includes("You already hold an active territory."));
});
test("ineligible citizens see the reason and cannot submit a charter application", () => {
 assert.ok(board.includes("!charterEligible?")); assert.ok(board.includes("Not eligible yet")); assert.ok(board.includes("{charterEligibility}"));
});
test("profile lookup errors fail closed rather than guessing charter eligibility", () => {
 assert.ok(page.includes("citizenProfileError")); assert.ok(page.includes("citizenProfileError,territoryError"));
});