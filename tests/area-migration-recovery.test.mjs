import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("owner profile helper and report links are split into their recorded historical migrations", async () => {
  const badge = await read("../supabase/migrations/20261126121853_grant_mrrobot_owner_and_public_admin_badge.sql");
  const reports = await read("../supabase/migrations/20261126122109_area_admin_reply_report_links.sql");
  assert.match(badge, /is_area_admin_profile\(p_user_id uuid\)/i);
  assert.match(badge, /insert into private\.area_admins/i);
  assert.match(badge, /grant execute on function public\.is_area_admin_profile\(uuid\) to anon,authenticated/i);
  assert.match(reports, /if not public\.is_area_admin\(\)/i);
  assert.match(reports, /reply\.post_id as target_post_id/i);
  assert.match(reports, /grant execute on function public\.get_area_admin_overview\(\) to authenticated/i);
});

test("grade-promotion notification migration extends the notification domain and adds its trigger", async () => {
  const sql = await read("../supabase/migrations/20261208133821_allow_grade_promotion_notifications.sql");
  assert.match(sql, /'grade_promotion'/);
  assert.match(sql, /create or replace function public\.area_notify_grade_promotion\(\)/i);
  assert.match(sql, /revoke all on function public\.area_notify_grade_promotion\(\) from public, anon, authenticated/i);
  assert.match(sql, /create trigger area_grade_promotion_notify/i);
});

test("admin post bypass retains penance and community-membership constraints", async () => {
  const sql = await read("../supabase/migrations/20261208220428_allow_area_admin_to_publish_without_territory_membership.sql");
  assert.match(sql, /public\.is_area_admin\(\)/);
  assert.match(sql, /citizen_penances/);
  assert.match(sql, /area_community_members/);
  assert.match(sql, /create policy "Citizens create own posts"/);
});


test("admin behaviour metrics count a thread when a non-author reply joins it", async () => {
  const sql = await read("../supabase/migrations/20261208215118_add_area_behaviour_metrics_to_admin_overview.sql");
  assert.match(sql, /'multi_participant_threads_30d'[\s\S]*?exists\s*\([\s\S]*?r\.author_id\s*<>\s*p\.author_id/i);
  assert.match(sql, /revoke all on function public\.get_area_admin_overview\(\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.get_area_admin_overview\(\) to authenticated/i);
});


test("Chronicle consequence-chain source adds a published-entry follow-up relationship and owner-only publisher", async () => {
  const sql = await read("../supabase/migrations/20261206161435_20261206173000_area_chronicle_consequence_chain.sql");
  assert.match(sql, /add column if not exists follows_entry_id uuid references public\.area_chronicle_entries\(id\) on delete set null/i);
  assert.match(sql, /create index if not exists area_chronicle_entries_follows_idx/i);
  assert.match(sql, /if not public\.is_area_admin\(\) then raise exception 'Owner access required\.'/i);
  assert.match(sql, /p_entry_type not in \('chapter','clue'\)/i);
  assert.match(sql, /where e\.id=p_follows_entry_id and e\.status='published'/i);
  assert.match(sql, /revoke all on function public\.admin_publish_area_chronicle_followup\(text,text,text,uuid,uuid\) from public,anon/i);
  assert.match(sql, /grant execute on function public\.admin_publish_area_chronicle_followup\(text,text,text,uuid,uuid\) to authenticated/i);
});


test("all remote-only historical migrations are restored from authoritative Supabase history", async () => {
  const files = [
    ["20261123204001_area_initial_social_schema.sql", /create table(?: if not exists)? public\.posts/i],
    ["20261123211048_area_secure_default_api_privileges.sql", /alter default privileges/i],
    ["20261123212142_area_harden_profile_and_signup.sql", /create or replace function/i],
    ["20261123212148_area_move_wallet_balance_private.sql", /private/i],
    ["20261123212154_area_create_private_wallet_on_signup.sql", /insert into private\.wallet_accounts/i],
    ["20261123212715_area_secure_private_wallet_rls.sql", /row level security/i],
    ["20261123212727_area_explicitly_deny_client_wallet_access.sql", /create policy/i],
    ["20261208215151_correct_multi_participant_thread_metric.sql", /create or replace function/i],
    ["20261212140821_area_fair_entry_roll_and_slums_encounters.sql", /p_reflection_key not in/i],
    ["20261212180021_area_fair_entry_roll_and_slums_encounters.sql", /coalesce\(p_reflection_key/i],
  ];
  for (const [name, pattern] of files) {
    const sql = await read(`../supabase/migrations/${name}`);
    assert.match(sql, pattern, `restored source ${name}`);
  }
});
