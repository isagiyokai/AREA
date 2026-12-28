import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const privacyWorkflow = await readFile(new URL("../.github/workflows/area-privacy.yml", import.meta.url), "utf8");
const webWorkflow = await readFile(new URL("../.github/workflows/area-web-checks.yml", import.meta.url), "utf8");
const migrationNames = await readdir(new URL("../supabase/migrations/", import.meta.url));
const migrationName = migrationNames.find(name => name.endsWith("_area_grade_notification_trigger_empty_search_path.sql"));
assert.ok(migrationName, "grade notification search-path migration exists");
const migration = await readFile(new URL(`../supabase/migrations/${migrationName}`, import.meta.url), "utf8");

test("PR SQL integration runs without write-capable or persisted Git credentials", () => {
  assert.match(privacyWorkflow, /permissions:\s*\n\s*contents:\s*read/i);
  assert.doesNotMatch(privacyWorkflow, /contents:\s*write/i);
  assert.doesNotMatch(privacyWorkflow, /persist-credentials:\s*true/i);
  assert.match(privacyWorkflow, /persist-credentials:\s*false/i);
  assert.doesNotMatch(privacyWorkflow, /git push origin/i);
  assert.doesNotMatch(privacyWorkflow, /npm-lockfile:/i);
  assert.match(webWorkflow, /persist-credentials:\s*false/i);
});

test("grade-promotion notification SECURITY DEFINER trigger has an empty search path", () => {
  assert.match(migration, /create or replace function public\.area_notify_grade_promotion\(\)[\s\S]*?security definer[\s\S]*?set search_path\s*=\s*''/i);
  assert.match(migration, /insert into public\.notifications/i);
  assert.match(migration, /revoke all on function public\.area_notify_grade_promotion\(\)[\s\S]*?from public, anon, authenticated/i);
});
