import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const migrationNames = await readdir(new URL("../supabase/migrations/", import.meta.url));
async function readPrivacySql(suffix, fallback) {
  const migration = migrationNames.find((name) => name.endsWith(suffix));
  if (migration) {
    return readFile(new URL(`../supabase/migrations/${migration}`, import.meta.url), "utf8");
  }
  return readFile(new URL(fallback, import.meta.url), "utf8");
}

const social = await readPrivacySql("_area_private_social_reads.sql", "../supabase/patches/area_private_social_reads.sql");
const events = await readPrivacySql("_area_private_event_reads.sql", "../supabase/patches/area_private_event_reads.sql");

test("reaction and repost metadata inherit the parent post's RLS visibility", () => {
  assert.match(social, /Post reactions follow post visibility/i);
  assert.match(social, /Post reposts follow post visibility/i);
  assert.match(social, /exists\s*\([\s\S]*?from public\.posts p[\s\S]*?where p\.id = post_reactions\.post_id/i);
  assert.match(social, /exists\s*\([\s\S]*?from public\.posts p[\s\S]*?where p\.id = post_reposts\.post_id/i);
  assert.doesNotMatch(social, /using\s*\(\s*true\s*\)/i);
  assert.doesNotMatch(social, /publish_area_poll|create_area_reply/i);
});

test("event visibility mirrors community post access: standalone/open public, invite-only restricted", () => {
  assert.match(events, /community_id is null/i);
  assert.match(events, /created_by = \(select auth\.uid\(\)\)/i);
  assert.match(events, /from public\.area_communities c[\s\S]*?c\.access_mode <> 'invite_only'[\s\S]*?from public\.area_community_members cm[\s\S]*?cm\.community_id = c\.id[\s\S]*?cm\.user_id = \(select auth\.uid\(\)\)/i);
  assert.doesNotMatch(events, /AREA events are public[\s\S]*?using\s*\(\s*true\s*\)/i);
});

test("event RSVP counts apply the same visibility rule as event rows", () => {
  assert.match(events, /create or replace function public\.get_area_event_counts\(\)/i);
  assert.match(events, /security definer/i);
  assert.match(events, /e\.community_id is null[\s\S]*?e\.created_by = \(select auth\.uid\(\)\)[\s\S]*?from public\.area_communities c[\s\S]*?c\.access_mode <> 'invite_only'[\s\S]*?from public\.area_community_members cm[\s\S]*?cm\.community_id = c\.id[\s\S]*?cm\.user_id = \(select auth\.uid\(\)\)/i);
  assert.match(events, /revoke all on function public\.get_area_event_counts\(\) from public/i);
  assert.match(events, /grant execute on function public\.get_area_event_counts\(\) to anon, authenticated/i);
});
