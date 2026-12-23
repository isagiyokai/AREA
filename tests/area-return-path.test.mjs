import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("signed-in home surfaces only the citizen's own upcoming commitments", () => {
  assert.ok(home.includes('supabase.from("area_event_rsvps").select("event_id").eq("user_id",user.id).eq("status","going")'));
  assert.ok(home.includes('.in("id",eventIds).gte("starts_at",now).is("cancelled_at",null)'));
  assert.ok(home.includes("YOUR OPEN THREADS"));
  assert.ok(home.includes("YOU SAID YOU'RE GOING"));
  assert.ok(home.includes('href={"/events#event-"+event.id}'));
});

test("return path uses existing notification history and real event links, not fabricated engagement", () => {
  assert.ok(home.includes("unreadCount>0?"));
  assert.ok(home.includes('href="/notifications"'));
  assert.ok(home.includes("No upcoming gathering you have committed to yet"));
  assert.doesNotMatch(home, /streak|daily XP|invite reward/i);
});

test("return path is hidden from guests and styled as a lightweight rail panel", () => {
  assert.ok(home.includes('{signedIn&&<div className="rail-block return-path-block"'));
  assert.ok(css.includes(".return-path-block{display:grid;gap:9px"));
});
