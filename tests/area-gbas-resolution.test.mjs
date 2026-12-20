import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [migration, feed] = await Promise.all([
  readFile(new URL("../supabase/migrations/20261219165819_area_gbas_gbos_resolution_outcomes.sql", import.meta.url), "utf8"),
  readFile(new URL("../src/components/feed.tsx", import.meta.url), "utf8"),
]);

test("Gbas Gbos outcomes distinguish concession from walking away", () => {
  assert.match(migration, /resolution in \('conceded', 'walked_away'\)/);
  assert.match(migration, /winner_id uuid references auth\.users/);
  assert.match(migration, /v_winner_id := case/);
  assert.match(migration, /No winner was declared/);
  assert.match(migration, /p_resolution is null or p_resolution not in/);
  assert.match(migration, /notification_type, message/);
  assert.match(migration, /chronicle_outcome/);
  assert.match(migration, /np.arguments_enabled = false/);
  assert.match(migration, /entry_type, status, created_by, published_at/);
  assert.match(migration, /'outcome', 'published'/);
});

test("Gbas Gbos closure is participant-only and records a Chronicle outcome", () => {
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /v_user_id not in \(v_challenge\.challenger_id, v_challenge\.challenged_id\)/);
  assert.match(migration, /for update/);
  assert.match(migration, /revoke all on function public\.resolve_argument_challenge/);
  assert.match(migration, /grant execute on function public\.resolve_argument_challenge/);
});

test("Street offers a deliberate confirmation before concession or walk-away", () => {
  assert.match(feed, /resolve_argument_challenge/);
  assert.match(feed, />Concede<\/button>/);
  assert.match(feed, />Walk away<\/button>/);
  assert.match(feed, /Confirm concession/);
  assert.match(feed, /Confirm walk away/);
  assert.match(feed, /challenge-outcome/);
});
