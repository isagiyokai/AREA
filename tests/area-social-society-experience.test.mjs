import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("AREA is installable and the service worker handles privacy-conscious push", async () => {
  const [manifest, worker, layout, navigation, install, offline, registration, installManager] = await Promise.all([
    read("../src/app/manifest.ts"),
    read("../public/area-sw.js"),
    read("../src/app/layout.tsx"),
    read("../src/components/site-navigation.tsx"),
    read("../src/components/install-area-control.tsx"),
    read("../public/offline.html"),
    read("../src/components/area-service-worker.tsx"),
    read("../src/components/area-install-manager.tsx"),
  ]);
  assert.match(manifest, /display: "standalone"/);
  assert.match(manifest, /area-icon\.svg/);
  assert.match(layout, /manifest: "\/manifest\.webmanifest"/);
  assert.match(worker, /addEventListener\("push"/);
  assert.match(worker, /clients\.matchAll/);
  assert.match(worker, /client\.focused/);
  assert.match(worker, /showNotification/);
  assert.match(worker, /notificationclick/);
  assert.match(navigation, /AREA_PUSH/);
  assert.match(navigation, /setAppBadge/);
  assert.match(navigation, /clearAppBadge/);
  assert.match(navigation, /removeEventListener\("message"/);
  assert.match(install, /getAreaInstallPrompt/);
  assert.match(install, /Add to Home Screen/);
  assert.match(worker, /request\.mode !== "navigate"/);
  assert.match(worker, /cache\.addAll\(\["\/offline\.html", "\/area-icon\.svg"\]\)/);
  assert.match(offline, /private pages out of its offline cache/);
  assert.match(layout, /AreaServiceWorker/);
  assert.match(layout, /AreaInstallManager/);
  assert.match(install, /area:installprompt/);
  assert.match(installManager, /beforeinstallprompt/);
  assert.match(installManager, /setAreaInstallPrompt/);
  assert.match(registration, /navigator\.serviceWorker\.register/);
  assert.doesNotMatch(registration, /Notification\.requestPermission/);
});

test("push permission is only requested after an explicit user action", async () => {
  const component = await read("../src/components/push-permission-control.tsx");
  assert.match(component, /onClick=\{\(\) => void togglePush\(\)\}/);
  assert.match(component, /Notification\.requestPermission\(\)/);
  assert.match(component, /navigator\.serviceWorker\.register\("\/area-sw\.js"/);
  assert.match(component, /pushManager\.subscribe/);
  assert.match(component, /isIOSHomeScreenRequired/);
  assert.match(component, /Home Screen first/);
});

test("push backend verifies the user and only sends opted-in, generic notifications", async () => {
  const [edge, migration, grants] = await Promise.all([
    read("../supabase/functions/area-web-push/index.ts"),
    read("../supabase/migrations/20261219184307_area_web_push_and_social_hangouts.sql"),
    read("../supabase/migrations/20261219184419_area_push_service_role_reads.sql"),
  ]);
  assert.match(edge, /admin\.auth\.getUser\(token\)/);
  assert.match(edge, /area_push_upsert_subscription/);
  assert.match(edge, /area_notification_preferences/);
  assert.match(edge, /PushMessageError/);
  assert.match(edge, /notificationCopy/);
  assert.match(edge, /New post from someone you follow/);
  assert.match(edge, /New message/);
  assert.match(edge, /starter_introduction/);
  assert.match(edge, /connections_enabled/);
  assert.match(migration, /private\.area_push_subscriptions/);
  assert.match(migration, /x-area-push-hook/);
  assert.match(migration, /after insert on public\.notifications/i);
  assert.match(migration, /revoke all on table private\.area_push_subscriptions from public, anon, authenticated/i);
  assert.match(grants, /grant select on table public\.notifications to service_role/i);
  assert.match(grants, /grant select on table public\.area_notification_preferences to service_role/i);
});

test("microphone is asleep by default and only wakes for a short explicit command", async () => {
  const [status, guide] = await Promise.all([
    read("../src/components/status-window.tsx"),
    read("../src/components/citizen-guide.tsx"),
  ]);
  assert.match(status, /engine\.continuous = false/);
  assert.match(status, /engine\.start\(\)/);
  assert.match(status, /setTimeout\([\s\S]*?7000\)/);
  assert.match(status, /if \(!open && recognition\.current\) stopVoice\(\)/);
  assert.match(status, /Microphone asleep until you tap Speak/);
  assert.doesNotMatch(status, /if \(voiceEnabled\.current && recognition\.current === engine\)[\s\S]*?engine\.start\(\)/);
  assert.match(guide, /microphone has a sleep switch/i);
  assert.match(guide, /area:open-status/);
});

test("manual and automatic dice choices call the same authoritative roll", async () => {
  const [flow, migration] = await Promise.all([
    read("../src/components/area-entry-flow.tsx"),
    read("../supabase/migrations/20261219184307_area_web_push_and_social_hangouts.sql"),
  ]);
  assert.match(flow, /roll\("manual"\)/);
  assert.match(flow, /roll\("automatic"\)/);
  assert.match(flow, /rpc\("roll_area_entry_class"\)/);
  assert.match(flow, /same fair server-side six-sided roll/i);
  assert.match(flow, /die-face die-front/);
  assert.match(flow, /die-face die-back/);
  assert.match(flow, /dieGlyphs/);
  assert.match(migration, /v_iron numeric := 4/);
  assert.match(migration, /v_pattern numeric := 4/);
  assert.match(migration, /v_human numeric := 4/);
  assert.match(migration, /v_adapt numeric := 4/);
  assert.match(migration, /v_draw := random\(\) \* v_total/);
  assert.match(migration, /no answer guarantees/i);
});

test("casual public invitations reuse the existing event and RSVP system", async () => {
  const [board, migration] = await Promise.all([
    read("../src/components/events-board.tsx"),
    read("../supabase/migrations/20261219184307_area_web_push_and_social_hangouts.sql"),
  ]);
  assert.match(board, /label:"Picnic"/);
  assert.match(board, /label:"Food run"/);
  assert.match(board, /label:"Walk & gist"/);
  assert.match(board, /setEventType\("hangout"\)/);
  assert.match(board, /value="hangout"/);
  assert.match(migration, /'hangout'/);
});

test("the Street shows real open invitations and live arguments instead of static prompts", async () => {
  const [home, events, migration] = await Promise.all([
    read("../src/app/page.tsx"),
    read("../src/components/events-board.tsx"),
    read("../supabase/migrations/20261219185121_area_live_social_surfaces.sql"),
  ]);
  assert.match(home, /from\("area_events"\)[\s\S]*?eq\("event_type","hangout"\)/);
  assert.match(home, /rpc\("get_area_active_arguments"\)/);
  assert.match(home, /OPEN INVITES/);
  assert.match(home, /Arguments in motion/);
  assert.doesNotMatch(home, /Jollof rice: who really get am/);
  assert.match(events, /navigator\.share/);
  assert.match(events, /navigator\.clipboard/);
  assert.match(events, /id=\{"event-"\+event\.id\}/);
  assert.match(migration, /p\.community_id is null/);
  assert.match(migration, /p\.community_hidden_at is null/);
  assert.match(migration, /status in \('pending','active'\)/);
});

test("followed public posts create awareness while blocked and community posts stay quiet", async () => {
  const migration = await read("../supabase/migrations/20261219185314_area_followed_post_awareness.sql");
  const edge = await read("../supabase/functions/area-web-push/index.ts");
  const nav = await read("../src/components/site-navigation.tsx");
  assert.match(migration, /notification_type.*new_post/s);
  assert.match(migration, /new\.community_id is not null/);
  assert.match(migration, /new\.community_hidden_at is not null/);
  assert.match(migration, /np\.social_enabled/);
  assert.match(migration, /public\.user_blocks/);
  assert.match(migration, /private\.area_push_subscriptions/);
  assert.match(edge, /row\.notification_type === "new_post"/);
  assert.match(edge, /area-follow-post-/);
  assert.match(nav, /type === "new_post"/);
  assert.match(nav, /notification_type\?: string/);
  assert.match(nav, /!== "direct_message"/);
});

test("new-post notifications preserve every existing notification type", async () => {
  const migration = await read("../supabase/migrations/20261219190136_area_notification_type_compatibility.sql");
  for (const type of [
    "argument_invitation","argument_response","argument_escalation","escalation_response",
    "post_reply","quote_post","mention_post","mention_reply","direct_message",
    "community_case_opened","community_case_resolved","starter_introduction","chronicle_outcome",
    "grade_promotion","community_join_request","community_join_approved","community_join_rejected","new_post",
  ]) assert.ok(migration.includes("'" + type + "'"), "Missing notification type: " + type);
  assert.match(migration, /p\.social_enabled/);
});

test("signing out removes the current device push subscription before auth sign-out", async () => {
  const nav = await read("../src/components/site-navigation.tsx");
  assert.match(nav, /async function handleSignOut/);
  assert.match(nav, /area-web-push/);
  assert.match(nav, /subscription\.unsubscribe\(\)/);
  assert.match(nav, /form\.submit\(\)/);
  assert.match(nav, /onSubmit=\{handleSignOut\}/);
});

test("territory owners can host events on their own ground", async () => {
  const migration = await read("../supabase/migrations/20261220123000_area_event_territory_owner_access.sql");
  assert.match(migration, /and not exists\(select 1 from public\.agbero_territories t where t\.owner_id=v_user and t\.active=true\)/);
  assert.match(migration, /grant execute on function public\.create_area_event\(text,text,text,timestamptz,timestamptz,text,uuid\) to authenticated/i);
});

test("completed non-cash territory obligations permit citizen and owner release", async () => {
  const migration = await read("../supabase/migrations/20261220123000_area_event_territory_owner_access.sql");
  assert.match(migration, /create or replace function public\.citizen_leave_agbero_territory/i);
  assert.match(migration, /create or replace function public\.owner_release_agbero_citizen/i);
  assert.match(migration, /v_membership\.duty_paid_ac<v_membership\.duty_due_ac\s+and\s+\(v_membership\.noncash_obligation is null or not v_membership\.noncash_completed\)/i);
  assert.match(migration, /v_membership\.recharge_paid_ac<v_membership\.recharge_due_ac\s+and\s+\(v_membership\.recharge_obligation is null or not v_membership\.recharge_obligation_completed\)/i);
});
