import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const market=await readFile(new URL("../src/components/area-market.tsx",import.meta.url),"utf8");

test("market purchase and equip actions use independent per-item feedback keys",()=>{
 assert.ok(market.includes('const key="market:purchase:"+item.id'));
 assert.ok(market.includes('const key="market:equip:"+item.id'));
 assert.ok(market.includes('actions.isBusy("market:purchase:"+item.id)'));
 assert.ok(market.includes('actions.isBusy("market:equip:"+item.id)'));
 assert.ok(market.includes('actions.states["market:purchase:"+item.id]'));
 assert.ok(market.includes('actions.states["market:equip:"+item.id]'));
});

test("market reconciles committed purchases/equipment before presenting a retryable failure",()=>{
 assert.ok(market.includes('from("citizen_inventory").select("item_id,equipped")'));
 assert.ok(market.includes("This item is already in your inventory. No second purchase was made."));
 assert.ok(market.includes("Purchase confirmed, but your inventory could not refresh."));
 assert.ok(!market.includes("setLoadError(message)"));
});
