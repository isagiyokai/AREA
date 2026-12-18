import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261218073931_area_territory_charters_and_citizen_succession.sql", import.meta.url), "utf8");
const board = readFileSync(new URL("../src/components/territories-board.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("../src/app/territories/page.tsx", import.meta.url), "utf8");

test("territory owners can choose open or tollbound passage", () => {
  assert.match(migration, /access_mode in \('open','tollbound'\)/);
  assert.match(migration, /owner_set_agbero_access_mode/);
  assert.match(migration, /agbero_one_active_territory_per_owner/);
  assert.match(migration, /Open passage means exactly that: no entry recharge, stamp duty, or exit lock/);
  assert.match(migration, /citizen_leave_agbero_territory/);
  assert.match(board, /Open — free entry and exit/);
  assert.match(board, /Tollbound — settle before exit/);
  assert.match(board, /Leave territory/);
});

test("tollbound exits require settlement or completed obligations", () => {
  assert.match(migration, /v_mode='tollbound' and \(/);
  assert.match(migration, /duty_paid_ac<v_membership.duty_due_ac/);
  assert.match(migration, /recharge_paid_ac<v_membership.recharge_due_ac/);
  assert.match(migration, /noncash_obligation is not null and not v_membership.noncash_completed/);
  assert.match(migration, /recharge_paid_ac<v_membership.recharge_due_ac and v_membership.recharge_obligation is not null and not v_membership.recharge_obligation_completed/);
});

test("territory leadership can be challenged and succession is decided by current members", () => {
  assert.match(migration, /start_area_territory_challenge/);
  assert.match(migration, /cast_area_territory_challenge_vote/);
  assert.match(migration, /resolve_area_territory_challenge/);
  assert.match(migration, /join public.agbero_memberships m[\s\S]*m.status='inside'/);
  assert.match(migration, /v_support>v_oppose/);
  assert.match(migration, /set owner_id=v_challenge.challenger_id/);
  assert.match(migration, /insert into public.area_chronicle_entries/);
  assert.match(migration, /A challenge has been called at/);
  assert.match(board, /Challenge the owner/);
  assert.match(board, /Back the challenger/);
  assert.match(board, /Keep the owner/);
  assert.match(board, /Reveal outcome/);
  assert.match(page, /get_area_territory_challenge_status/);
});
