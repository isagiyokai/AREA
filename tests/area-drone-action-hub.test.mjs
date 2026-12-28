import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [status, launcher, navigation, feed, css, realtimeMigration, events] = await Promise.all([
  readFile(new URL("../src/components/status-window.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/area-create-launcher.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/site-navigation.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/feed.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/globals.css", import.meta.url), "utf8"),
  readFile(new URL("../supabase/migrations/20261219165352_area_notifications_realtime.sql", import.meta.url), "utf8"),
  readFile(new URL("../src/components/events-board.tsx", import.meta.url), "utf8"),
]);

test("drone opens two distinct quick actions and preserves the status window", () => {
  assert.match(status, /setLauncherOpen\(value => !value\)/);
  assert.match(status, /AreaCreateLauncher open=\{launcherOpen\}/);
  assert.match(status, /onStatus=\{\(\) => \{ setLauncherOpen\(false\); setOpen\(true\); \}\}/);
  assert.match(launcher, /<strong>Status<\/strong>/);
  assert.match(launcher, /<strong>Create<\/strong>/);
});

test("the drone morphs into the action hub instead of exposing a separate close control", () => {
  assert.match(status, /className=\{"area-status-drone" \+ \(launcherOpen \? " is-open" : ""\)/);
  assert.match(status, /aria-haspopup="true"/);
  assert.match(status, /aria-controls="area-drone-quick-actions"/);
  assert.match(status, /aria-label=\{launcherOpen \? "Close quick actions" : "Open AREA quick actions"\}/);
  assert.match(status, /area-status-drone-mark/);
  assert.match(status, /launcherWasOpen\.current && !launcherOpen && !open/);
  assert.match(launcher, /className="area-drone-dismiss" aria-hidden="true" tabIndex=\{-1\}/);
  assert.doesNotMatch(launcher, /area-drone-launcher-close/);
  assert.match(css, /\.area-status-drone\.is-open \.area-status-drone-mark/);
  assert.doesNotMatch(css, /area-status-drone\.is-open \.area-status-drone-mark\{transform:rotate\(135deg\)/);
  assert.match(css, /\.area-status-controls\.is-open\{z-index:87\}/);
  assert.match(css, /area-orbit-rise/);
  assert.match(css, /\.area-drone-orb:nth-child\(3\)\{animation-delay:90ms\}/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /\.area-drone-orb\{transition:none\}/);
});

test("the drone offers a direct path into the existing gathering form", () => {
  assert.match(launcher, /href="\/events#event-create"/);
  assert.match(launcher, /<strong>Gather<\/strong>/);
  assert.match(events, /id="event-create" className="event-create-panel"/);
  assert.match(events, /create_area_event/);
});

test("quick composer reuses the atomic poll publisher and existing post table", () => {
  assert.match(launcher, /sb\.rpc\("publish_area_poll"/);
  assert.match(launcher, /sb\.from\("posts"\)\.insert/);
  assert.match(launcher, /2–4 different options/);
  assert.match(launcher, /Post published/);
  assert.match(launcher, /View on the Street/);
  assert.match(launcher, /aria-modal="true"/);
  assert.match(launcher, /document\.body\.style\.overflow = "hidden"/);
  assert.match(launcher, /event\.key === "Escape"/);
});

test("More menu is dismissible from outside and restores keyboard focus", () => {
  assert.match(navigation, /moreTriggerRef = useRef/);
  assert.match(navigation, /morePanelRef = useRef/);
  assert.match(navigation, /firstItem\?\.focus\(\)/);
  assert.match(navigation, /event\.key === "Tab"/);
  assert.match(navigation, /!panel\.contains\(document\.activeElement\)/);
  assert.match(navigation, /aria-label="Close More menu"/);
  assert.match(navigation, /moreTriggerRef\.current\?\.focus\(\)/);
  assert.match(navigation, />Dock ↓<\/button>/);
  assert.match(navigation, /AREA \/ QUICK ACCESS · SWIPE UP TO EXPAND/);
  assert.match(css, /\.area-mobile-more-grip/);
  assert.match(css, /\.area-mobile-more\{position:fixed;z-index:82;/);
  assert.match(css, /\.area-mobile-more-backdrop\{position:fixed;inset:0;z-index:81/);
});

test("navigation subscribes to recipient-scoped unread notifications and messages", () => {
  assert.match(navigation, /table: "notifications", filter: "recipient_id=eq\."/);
  assert.match(navigation, /table: "direct_messages", filter: "recipient_id=eq\."/);
  assert.match(navigation, /setUnreadMessages\(messages\.error\?null:messages\.count\?\?0\)/);
  assert.match(navigation, /New message waiting in your inbox/);
  assert.match(navigation, /New activity in AREA/);
  assert.match(navigation, /totalUnread===null/);
  assert.match(navigation, /totalUnread/);
});

test("Street announces new public posts without forcing a feed jump", () => {
  assert.match(feed, /table:"posts"/);
  assert.match(feed, /newStreetPosts>0/);
  assert.match(feed, /Bring me up to date/);
  assert.doesNotMatch(feed, /router\.push\("\/p\/" \+ postId\)/);
});

test("new interactions remain responsive and respect reduced motion", () => {
  assert.match(css, /\.area-drone-orb/);
  assert.match(css, /\.area-create-dialog/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /max-width:600px/);
});

test("notifications are included in the database publication the live badge listens to", () => {
  assert.match(realtimeMigration, /alter publication supabase_realtime add table public\.notifications/i);
});
