import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261224132203_community_invite_acceptance_loop.sql", import.meta.url), "utf8");
const account = await readFile(new URL("../src/app/account/page.tsx", import.meta.url), "utf8");

test("a successful invite redemption notifies the person who created the invite", () => {
  assert.ok(migration.includes("v_inviter uuid"));
  assert.ok(migration.includes("i.created_by"));
  assert.ok(migration.includes("v_inviter <> v_user"));
  assert.ok(migration.includes("'community_invite_accepted'"));
  assert.ok(migration.includes("recipient_id, actor_id, notification_type, message, community_id"));
  assert.ok(migration.includes("v_community_name"));
});

test("notification is sent only after membership and invite usage are committed", () => {
  const memberInsert = migration.indexOf("insert into public.area_community_members");
  const useUpdate = migration.indexOf("update public.area_community_invites");
  const notify = migration.indexOf("insert into public.notifications");
  assert.ok(memberInsert >= 0 && useUpdate > memberInsert && notify > useUpdate);
  assert.ok(migration.indexOf("if not found then raise exception 'This invitation is no longer available.'") < notify);
  assert.ok(migration.includes("if v_inviter is not null and v_inviter <> v_user"));
});

test("invite acceptance respects community notification preferences and valid notification types", () => {
  assert.ok(migration.includes("'community_invite_accepted'"));
  assert.ok(migration.includes("then p.community_enabled"));
  assert.ok(migration.includes("community_invite_accepted','new_post'"));
});

test("the inbox labels invite acceptance and opens the community itself, not its join-request queue", () => {
  assert.ok(account.includes('n.notification_type==="community_invite_accepted"?"Invitation accepted"'));
  assert.ok(account.includes('n.notification_type==="community_invite_accepted"?"Welcome new member ↗"'));
  assert.ok(account.includes('n.notification_type==="community_join_request"?"#join-requests":""'));
});
