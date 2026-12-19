import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [migration, edge, panel, page, tsconfig] = await Promise.all([
  readFile(new URL("../supabase/migrations/20261219170244_area_self_service_account_deletion.sql", import.meta.url), "utf8"),
  readFile(new URL("../supabase/functions/delete-account/index.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/components/delete-account-panel.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/account/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../tsconfig.json", import.meta.url), "utf8"),
]);

test("deletion is blocked by outstanding money, governance, court and leadership duties", () => {
  for (const fragment of [
    "private.area_admins",
    "private.wallet_accounts",
    "public.agbero_territories",
    "public.agbero_memberships",
    "public.area_communities",
    "public.community_cases",
    "public.community_case_votes",
    "public.community_case_witness_reports",
    "public.community_case_witness_votes",
    "public.argument_challenges",
    "public.area_territory_challenges",
    "private.area_payment_orders",
  ]) assert.ok(migration.includes(fragment), "missing deletion blocker: " + fragment);
});

test("historical moderation and payment records are anonymized rather than orphaned", () => {
  assert.match(migration, /area_community_bans_banned_by_fkey[\s\S]*on delete set null/i);
  assert.match(migration, /area_community_content_actions_acted_by_fkey[\s\S]*on delete set null/i);
  assert.match(migration, /community_cases_source_report_id_fkey[\s\S]*on delete set null/i);
  assert.match(migration, /m\.status = 'inside'/);
  assert.match(migration, /t\.access_mode = 'tollbound'/);
  assert.match(migration, /provider_payload = jsonb_build_object\('anonymized', true\)/);
  assert.match(migration, /cancelled_at = case when starts_at > now\(\)/);
});

test("Edge Function verifies recent user authentication and never accepts a target user ID", () => {
  assert.match(edge, /withSupabase\(\{ auth: "user" \}/);
  assert.match(edge, /ctx\.userClaims\?\.id/);
  assert.match(edge, /ctx\.jwtClaims as/);
  assert.match(edge, /auth_time/);
  assert.match(edge, /now - authTime > 300/);
  assert.match(edge, /body\.confirmation !== "DELETE"/);
  assert.doesNotMatch(edge, /body\.userId|body\.user_id/);
  assert.match(edge, /auth\.admin\.deleteUser\(userId\)/);
});

test("owned storage is removed through the Storage API before auth deletion", () => {
  assert.match(edge, /get_my_account_storage_objects/);
  assert.match(edge, /storage\.from\(bucket\)\.remove/);
  assert.ok(edge.indexOf("storage.from(bucket).remove") < edge.indexOf("auth.admin.deleteUser"));
});

test("account settings requires password reauthentication and typed confirmation", () => {
  assert.match(panel, /signInWithPassword/);
  assert.match(panel, /confirmation !== "DELETE"/);
  assert.match(panel, /functions\.invoke\("delete-account"/);
  assert.match(panel, /Permanently delete my account/);
  assert.match(page, /DeleteAccountPanel email=\{user\.email\|\|""\}/);
});

test("Deno Edge Function source is excluded from the Next.js typecheck", () => {
  assert.match(tsconfig, /"supabase\/functions"/);
});
