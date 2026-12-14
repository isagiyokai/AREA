import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("entry class roll remains server-authoritative and one-time", async () => {
  const sql = await read("../supabase/migrations/20261212140821_area_fair_entry_roll_and_slums_encounters.sql");
  assert.match(sql, /auth\\.uid\\(\\)/);
  assert.match(sql, /for update/i);
  assert.match(sql, /if v_profile\\.area_entry_tier is not null then/i);
  assert.match(sql, /floor\\(random\\(\\) \\* 6\\)::integer \\+ 1/i);
  assert.match(sql, /v_face <= 2[\\s\\S]*?v_class := 'slums'[\\s\\S]*?elsif v_face <= 4[\\s\\S]*?v_class := 'lapo'[\\s\\S]*?else[\\s\\S]*?v_class := 'nepo'/i);
  assert.match(sql, /insert into private\\.ac_ledger/i);
  assert.match(sql, /on conflict\\(user_id\\) do nothing/i);
});

test("awakening validates all answer domains and is idempotent", async () => {
  const sql = await read("../supabase/migrations/20261212140821_area_fair_entry_roll_and_slums_encounters.sql");
  for (const value of ["move", "observe", "pattern", "lead", "connect", "route", "protect", "understand", "rebuild"]) {
    assert.ok(sql.includes(value), `missing allowed answer: ${value}`);
  }
  assert.match(sql, /if v_awakening\\.user_id is not null then/i);
  assert.match(sql, /primary key references auth\\.users/i);
});

test("owner recovery is hashed, reserved and consumed once", async () => {
  const sql = await read("../supabase/migrations/20261212141009_area_admin_owner_recovery_after_citizen_reset.sql");
  assert.match(sql, /reserved_username = 'mrrobot'/);
  assert.match(sql, /extensions\\.digest\\(recovery_code,'sha256'\\)/);
  assert.match(sql, /consumed_at is null/i);
  assert.match(sql, /set consumed_at = now\\(\\)/i);
  assert.match(sql, /- 'admin_recovery_code'/);
});

test("entry resume RPC is authenticated and does not expose survey answers", async () => {
  const sql = await read("../supabase/migrations/20261214164745_area_entry_resume_state.sql");
  assert.match(sql, /auth\\.uid\\(\\)/);
  assert.match(sql, /private\\.area_entry_awakening/i);
  assert.match(sql, /ability_description/i);
  assert.doesNotMatch(sql, /survey_answers/i);
  assert.match(sql, /revoke all on function public\\.get_area_entry_state\\(\\) from public, anon/i);
  assert.match(sql, /grant execute on function public\\.get_area_entry_state\\(\\) to authenticated/i);
});

test("public waitlist confirmation does not reveal whether an email already has a queue position", async () => {
  const sql = await read("../supabase/migrations/20261214171147_area_waitlist_response_privacy.sql");
  assert.match(sql, /return jsonb_build_object\\('status', 'waiting'\\)/i);
  assert.doesNotMatch(sql, /queue_position|v_position/i);
  assert.match(sql, /grant execute on function public\\.submit_area_waitlist\\(text, text, text\\) to anon, authenticated/i);
});
