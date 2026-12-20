import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("entry class roll remains server-authoritative and one-time", async () => {
  const sql = await read("../supabase/migrations/20261212140821_area_fair_entry_roll_and_slums_encounters.sql");
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /for update/i);
  assert.match(sql, /if v_profile\.area_entry_tier is not null then/i);
  assert.match(sql, /floor\(random\(\) \* 6\)::integer \+ 1/i);
  assert.match(sql, /v_face <= 2[\s\S]*?v_class := 'slums'[\s\S]*?elsif v_face <= 4[\s\S]*?v_class := 'lapo'[\s\S]*?else[\s\S]*?v_class := 'nepo'/i);
  assert.match(sql, /insert into private\.ac_ledger/i);
  assert.match(sql, /on conflict\(user_id\) do nothing/i);
});

test("awakening validates all answer domains and is idempotent", async () => {
  const sql = await read("../supabase/migrations/20261212140821_area_fair_entry_roll_and_slums_encounters.sql");
  for (const value of ["move", "observe", "pattern", "lead", "connect", "route", "protect", "understand", "rebuild"]) {
    assert.ok(sql.includes(value), `missing allowed answer: ${value}`);
  }
  assert.match(sql, /if v_awakening\.user_id is not null then/i);
  assert.match(sql, /primary key references auth\.users/i);
});

test("owner recovery is hashed, reserved and consumed once", async () => {
  const sql = await read("../supabase/migrations/20261212141009_area_admin_owner_recovery_after_citizen_reset.sql");
  assert.match(sql, /reserved_username = 'mrrobot'/);
  assert.match(sql, /extensions\.digest\(recovery_code,'sha256'\)/);
  assert.match(sql, /consumed_at is null/i);
  assert.match(sql, /set consumed_at = now\(\)/i);
  assert.match(sql, /- 'admin_recovery_code'/);
});

test("entry resume RPC is authenticated and does not expose survey answers", async () => {
  const sql = await read("../supabase/migrations/20261214164745_area_entry_resume_state.sql");
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /private\.area_entry_awakening/i);
  assert.match(sql, /ability_description/i);
  assert.doesNotMatch(sql, /survey_answers/i);
  assert.match(sql, /revoke all on function public\.get_area_entry_state\(\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.get_area_entry_state\(\) to authenticated/i);
});

test("public waitlist confirmation is generic and email validation stays correct", async () => {
  const sql = await read("../supabase/migrations/20261214171300_area_waitlist_email_validation_fix.sql");
  assert.match(sql, /return jsonb_build_object\('status', 'waiting'\)/i);
  assert.doesNotMatch(sql, /queue_position|v_position/i);
  assert.match(sql, /\\\./);
  assert.match(sql, /grant execute on function public\.submit_area_waitlist\(text, text, text\) to anon, authenticated/i);
});


test("entry questions and reflection can be skipped without affecting the class roll", async () => {
  const sql = await read("../supabase/patches/area_optional_entry_awakening.sql");
  const ui = await read("../src/components/area-entry-flow.tsx");
  assert.match(sql, /v_survey := coalesce\(p_survey, '\{\}'::jsonb\)/);
  assert.match(sql, /if v_survey \? 'q1'/);
  assert.match(sql, /if v_survey \? 'q2'/);
  assert.match(sql, /if v_survey \? 'q3'/);
  assert.match(sql, /if v_reflection_key is null then/);
  assert.match(sql, /on conflict \(user_id\) do nothing/i);
  assert.doesNotMatch(sql, /area_class|area_entry_tier/i);
  assert.match(ui, /Skip questions/);
  assert.match(ui, /Surprise me/);
  assert.match(ui, /p_reflection_key: reflection \|\| null/);
});

test("first and repeated entry rolls use the configured tier starting AC", async () => {
  const sql = await read("../supabase/migrations/20261220123500_area_entry_roll_uses_configured_starting_ac.sql");
  assert.match(sql, /where t\.tier_key = v_profile\.area_entry_tier/i);
  assert.match(sql, /where t\.tier_key = v_tier/i);
  assert.match(sql, /'starting_ac',v_starting_ac/i);
  assert.doesNotMatch(sql, /case v_profile\.area_class when 'lapo' then 5000 when 'nepo' then 25000/i);
  assert.doesNotMatch(sql, /v_starting_ac := 25000|v_starting_ac := 5000/);
});

test("first and repeated entry rolls use the configured tier starting AC", async () => {
  const sql = await read("../supabase/migrations/20261220123500_area_entry_roll_uses_configured_starting_ac.sql");
  assert.match(sql, /where t\.tier_key = v_profile\.area_entry_tier/i);
  assert.match(sql, /where t\.tier_key = v_tier/i);
  assert.match(sql, /'starting_ac',v_starting_ac/i);
  assert.doesNotMatch(sql, /case v_profile\.area_class when 'lapo' then 5000 when 'nepo' then 25000/i);
  assert.doesNotMatch(sql, /v_starting_ac := 25000|v_starting_ac := 5000/);
});
