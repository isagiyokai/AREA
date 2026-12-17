import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/patches/area_promotion_achievement_refresh.sql", import.meta.url), "utf8");

test("promotion refresh covers every derived achievement source", () => {
  assert.match(migration, /after insert or delete on public\.follows/i);
  assert.match(migration, /after insert or delete or update of challenger_id, challenged_id on public\.argument_challenges/i);
  assert.match(migration, /after insert or delete on public\.debtless_survivor_awards/i);
  assert.match(migration, /after insert or delete on public\.citizen_comeback_awards/i);
  assert.match(migration, /after insert or update of status, penance_until or delete on public\.community_cases/i);
});

test("both sides of relationships refresh and deletes use the old row", () => {
  assert.match(migration, /old\.follower_id[\s\S]*old\.followed_id/i);
  assert.match(migration, /old\.challenger_id[\s\S]*old\.challenged_id/i);
  assert.match(migration, /old\.citizen_id/);
  assert.match(migration, /if tg_op = 'DELETE' then\s+return old/i);
});

test("promotion functions use an empty search path and remain server-owned", () => {
  assert.match(migration, /alter function public\.area_evaluate_grade_promotion\(uuid\) set search_path = ''/i);
  assert.match(migration, /security definer[\s\S]*set search_path = ''/i);
  assert.match(migration, /revoke all on function public\.area_promotion_event_dispatch\(\) from public, anon, authenticated/i);
});

test("achievement view and promotion criteria are not replaced or bypassed", () => {
  assert.doesNotMatch(migration, /create table|drop view|create or replace view/i);
  assert.match(migration, /perform public\.area_evaluate_grade_promotion\(new\.author_id\)/i);
  assert.match(migration, /perform public\.area_evaluate_grade_promotion\(v_owner\)/i);
});
