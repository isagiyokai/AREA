import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("territory owners count as present for social participation without entering their own territory", async () => {
  const migration = await read("../supabase/patches/area_territory_owner_social_access.sql");
  assert.match(migration, /create or replace function private\.area_citizen_has_street_access/i);
  assert.match(migration, /not exists\s*\(\s*select 1 from public\.agbero_territories t where t\.active = true\s*\)/i);
  assert.match(migration, /m\.citizen_id = p_user and m\.status = 'inside'/i);
  assert.match(migration, /t\.owner_id = p_user and t\.active = true/i);
  for (const name of [
    "private.area_guard_society_chat_message",
    "public.create_area_community",
    "public.join_area_community",
    "public.redeem_area_community_invite",
    "public.request_area_community_join",
  ]) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const start = migration.search(new RegExp("create or replace function " + escaped, "i"));
    assert.notEqual(start, -1, name + " must be replaced in the migration");
    const next = migration.indexOf("create or replace function ", start + 1);
    const body = migration.slice(start, next === -1 ? migration.length : next);
    assert.match(body, /private\.area_citizen_has_street_access\(v_user\)/i, name + " must use the shared access rule");
    assert.match(body, /security definer/i, name + " must preserve the trusted execution boundary");
    assert.match(body, /set search_path = ''/i, name + " must keep an empty search_path");
  }
  assert.match(migration, /drop trigger if exists area_guard_society_chat_message/i);
  assert.match(migration, /create trigger area_guard_society_chat_message/i);
});

test("the owner exception preserves non-owner territory gates and active penance", async () => {
  const integration = await read("../supabase/tests/area_territory_owner_social_access.sql");
  assert.match(integration, /TEST_EXPECTED_NON_OWNER_BLOCK/);
  assert.match(integration, /TEST_EXPECTED_NON_OWNER_JOIN_BLOCK/);
  assert.match(integration, /TEST_EXPECTED_NON_OWNER_REQUEST_BLOCK/);
  assert.match(integration, /TEST_EXPECTED_NON_OWNER_INVITE_BLOCK/);
  assert.match(integration, /TEST_EXPECTED_NON_OWNER_CHAT_BLOCK/);
  assert.match(integration, /TEST_EXPECTED_PENANCE_BLOCK/);
  assert.match(integration, /rollback;/i);
});
