import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("the Argument Yard only surfaces public, non-hidden Street conversations", async () => {
  const page = await read("../src/app/gbas-gbos/page.tsx");
  assert.match(page, /\.is\("community_id",null\)/);
  assert.match(page, /\.is\("community_hidden_at",null\)/);
  assert.match(page, /posts!inner\(id,content,community_id,community_hidden_at\)/);
  assert.match(page, /\.is\("posts\.community_id",null\)/);
  assert.match(page, /\.is\("posts\.community_hidden_at",null\)/);
});

test("Street posts and public events can be shared into the Commons", async () => {
  const feed = await read("../src/components/feed.tsx");
  const events = await read("../src/components/events-board.tsx");
  const commons = await read("../src/components/society-chat.tsx");
  assert.match(feed, /sharePostToCommons/);
  assert.match(feed, /Share to Commons/);
  assert.match(feed, /area_society_chat_messages/);
  assert.match(events, /shareEventToCommons/);
  assert.match(events, /Share to Commons/);
  assert.match(events, /area_society_chat_messages/);
  assert.match(commons, /https\?:/);
  assert.match(commons, /society-chat-link/);
  assert.match(commons, /target="_blank"/);
});

test("public event recaps become Chronicle memory only after the event and two going RSVPs", async () => {
  const migration = await read("../supabase/migrations/20261220130000_area_event_chronicle_memory.sql");
  const events = await read("../src/components/events-board.tsx");
  const page = await read("../src/app/events/page.tsx");
  const chronicle = await read("../src/app/chronicle/page.tsx");
  assert.match(migration, /e\.created_by = v_user/);
  assert.match(migration, /e\.community_id is null/);
  assert.match(migration, /e\.cancelled_at is null/);
  assert.match(migration, /v_event\.starts_at \+ interval '3 hours'/);
  assert.match(migration, /v_going_count < 2/);
  assert.match(migration, /entry_type,status,event_id/);
  assert.match(migration, /where event_id is not null/);
  assert.match(events, /publish_area_event_chronicle/);
  assert.match(events, /At least two citizens must have RSVP'd going/);
  assert.match(page, /area_chronicle_entries/);
  assert.match(chronicle, /entry_type: "chapter" \| "clue" \| "decision" \| "outcome" \| "event"/);
  assert.match(chronicle, /\/events#event-/);
});

test("event Chronicle recaps are linked to one public gathering and are not fabricated", async () => {
  const migration = await read("../supabase/migrations/20261220130000_area_event_chronicle_memory.sql");
  assert.match(migration, /create unique index if not exists area_chronicle_entries_one_event_recap/);
  assert.match(migration, /only the host can record a public gathering/i);
  assert.match(migration, /gathering must have ended/i);
  assert.match(migration, /At least two citizens must have RSVP/i);
});
