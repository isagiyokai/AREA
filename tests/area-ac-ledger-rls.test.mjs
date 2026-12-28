import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const migrationNames = await readdir(new URL("../supabase/migrations/", import.meta.url));
const migrationName = migrationNames.find(name => name.endsWith("_area_ac_ledger_rls_defense_in_depth.sql"));
assert.ok(migrationName, "AC ledger RLS migration exists");
const sql = await readFile(new URL(`../supabase/migrations/${migrationName}`, import.meta.url), "utf8");

test("AC ledger is protected by RLS and an explicit deny policy for client roles", () => {
  assert.match(sql, /alter table\s+private\.ac_ledger\s+enable row level security/i);
  assert.match(sql, /revoke all on table\s+private\.ac_ledger\s+from\s+public\s*,\s*anon\s*,\s*authenticated/i);
  assert.match(sql, /create policy ["']AC ledger is server managed only["']\s+on private\.ac_ledger\s+for all\s+to public\s+using\s*\(false\)\s+with check\s*\(false\)/i);
});

test("ledger migration preserves trusted server access and does not force RLS", () => {
  assert.doesNotMatch(sql, /force row level security/i);
  assert.doesNotMatch(sql, /revoke all on table\s+private\.ac_ledger\s+from\s+service_role/i);
  assert.doesNotMatch(sql, /grant .* on table\s+private\.ac_ledger\s+to\s+(anon|authenticated)/i);
});
