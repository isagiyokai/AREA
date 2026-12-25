import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261224131005_area_event_social_notifications.sql", import.meta.url), "utf8");
const account = await readFile(new URL("../src/app/account/page.tsx", import.meta.url), "utf8");
const events = await readFile(new URL("../src/components/events-board.tsx", import.meta.url), "utf8");
const hostControls = await readFile(new URL("../src/components/event-host-controls.tsx", import.meta.url), "utf8");

test("a real going RSVP notifies the host once and never notifies the host about themselves", () => {
  assert.ok(migration.includes("private.notify_area_event_rsvp"));
  assert.ok(migration.includes("new.status <> 'going'"));
  assert.ok(migration.includes("v_event.created_by = new.user_id"));
  assert.ok(migration.includes("notifications_one_event_rsvp_per_actor"));
  assert.ok(migration.includes("'event_rsvp'"));
});

test("event edits and cancellations notify existing participants through their notification preferences", () => {
  assert.ok(migration.includes("private.notify_area_event_changes"));
  assert.ok(migration.includes("'event_update'"));
  assert.ok(migration.includes("'event_cancelled'"));
  assert.ok(migration.includes("p.community_enabled"));
  assert.ok(migration.includes("p.social_enabled"));
  assert.ok(migration.includes("r.status in ('going','interested')"));
  assert.ok(hostControls.includes('rpc("update_area_event"'));
  assert.ok(hostControls.includes('rpc("cancel_area_event"'));
});

test("event notifications open the actual gathering from the inbox", () => {
  assert.ok(account.includes("event_id:string|null"));
  assert.ok(account.includes('href={"/events#event-"+n.event_id}'));
  assert.ok(account.includes('n.notification_type==="event_rsvp"'));
  assert.ok(account.includes('n.notification_type==="event_update"'));
  assert.ok(account.includes('n.notification_type==="event_cancelled"'));
});

test("RSVP remains a genuine citizen action, not a fabricated attendance signal", () => {
  assert.ok(events.includes('status:"going"'));
  assert.ok(events.includes('upsert({event_id:eventId,user_id:currentUserId,status}'));
  assert.ok(!migration.includes("insert into public.area_event_rsvps"));
});

test("event push notifications deep-link to the gathering and respect its notification category", async () => {
  const push = await readFile(new URL("../supabase/functions/area-web-push/index.ts", import.meta.url), "utf8");
  assert.ok(push.includes("event_id: string | null"));
  assert.ok(push.includes('event_id,challenge_id'));
  assert.ok(push.includes('type === "event_rsvp"'));
  assert.ok(push.includes('type === "event_update"'));
  assert.ok(push.includes('type === "event_cancelled"'));
  assert.ok(push.includes('`/events#event-${event.id}`'));
  assert.ok(push.includes('event?.community_id ? "community_enabled" : "social_enabled"'));
  assert.ok(push.includes('notificationCopy(row.notification_type, event'));
});
