import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [migration, account, territory, board] = await Promise.all([
  read("../supabase/migrations/20261228073325_area_grade_ladder_source_of_truth.sql"),
  read("../src/app/account/page.tsx"),
  read("../src/app/territories/page.tsx"),
  read("../src/components/territories-board.tsx"),
]);

test("promotion and charter enforcement use one private grade configuration", () => {
  assert.match(migration, /create or replace function private\.area_grade_config/);
  assert.match(migration, /create or replace function public\.get_area_grade_ladder/);
  assert.match(migration, /from private\.area_grade_config\(v_profile\.area_class\)/);
  assert.match(migration, /array_agg\(grade_title order by grade_step\)/);
  assert.doesNotMatch(migration, /array_position\(array\['Street Rookie'/);
});

test("the grade ladder RPC exposes only public ladder data to authenticated clients", () => {
  assert.match(migration, /revoke all on function private\.area_grade_config\(text\) from public, anon, authenticated/);
  assert.match(migration, /revoke all on function public\.get_area_grade_ladder\(text\) from public, anon, authenticated, service_role/);
  assert.match(migration, /grant execute on function public\.get_area_grade_ladder\(text\) to authenticated, service_role/);
});

test("account and territory interfaces consume the database ladder instead of hardcoded arrays", () => {
  assert.match(account, /get_area_grade_ladder/);
  assert.match(territory, /get_area_grade_ladder/);
  assert.doesNotMatch(account, /const gradePaths:Record/);
  assert.doesNotMatch(territory, /const gradeLadders:Record|const charterThresholds:Record/);
  assert.match(board, /charterThresholds\.slums/);
});
