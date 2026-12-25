import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261225120000_area_event_reminders.sql", import.meta.url), "utf8");
const account = await readFile(new URL("../src/app/account/page.tsx", import.meta.url), "utf8");
const push = await readFile(new URL("../supabase/functions/area-web-push/index.ts", import.meta.url), "utf8");

test("event reminders are scheduled hourly using the existing Postgres scheduler", () => {
  assert.ok(migration.includes("create extension if not exists pg_cron"));
  assert.ok(migration.includes("'area-event-reminders-hourly'"));
  assert.ok(migration.includes("'0 * * * *'"));
  assert.ok(migration.includes("select private.queue_area_event_reminders();"));
});

test("only current going RSVPs for non-cancelled events in the next 24 hours receive reminders", () => {
  assert.ok(migration.includes("e.cancelled_at is null"));
  assert.ok(migration.includes("e.starts_at > now()"));
  assert.ok(migration.includes("e.starts_at <= now() + interval '24 hours'"));
  assert.ok(migration.includes("r.status = 'going'"));
  assert.ok(migration.includes("r.user_id <> e.created_by"));
});

test("reminders are idempotent and cannot be created without a linked event", () => {
  assert.ok(migration.includes("notifications_one_event_reminder_per_recipient"));
  assert.ok(migration.includes("on conflict (recipient_id,event_id,notification_type)"));
  assert.ok(migration.includes("'event_reminder'"));
  assert.ok(migration.includes("event_id is not null"));
});

test("reminders respect open-street or private-community notification preferences", () => {
  assert.ok(migration.includes("when new.notification_type in ('event_rsvp','event_update','event_cancelled','event_reminder')"));
  assert.ok(migration.includes("then p.community_enabled"));
  assert.ok(migration.includes("else p.social_enabled"));
});

test("reminder inbox and push actions open the actual event", () => {
  assert.ok(account.includes('n.notification_type==="event_reminder"?"Gathering reminder"'));
  assert.ok(account.includes('n.notification_type==="event_cancelled"||n.notification_type==="event_reminder"'));
  assert.ok(push.includes('type === "event_reminder"'));
  assert.ok(push.includes("/events#event-"));
});
