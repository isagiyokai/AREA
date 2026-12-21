import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [migration, page, board, chronicle] = await Promise.all([
  readFile(new URL("../supabase/migrations/20261221060801_area_gbas_gbos_chronicle_link.sql", import.meta.url), "utf8"),
  readFile(new URL("../src/app/gbas-gbos/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/gbas-gbos-board.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/chronicle/page.tsx", import.meta.url), "utf8"),
]);

test("a Gbas Gbos outcome has one nullable, indexed source challenge", () => {
  assert.match(migration, /challenge_id uuid/);
  assert.match(migration, /foreign key \(challenge_id\)[\s\S]*references public\.argument_challenges\(id\)[\s\S]*on delete set null/);
  assert.match(migration, /check \(challenge_id is null or entry_type = 'outcome'\)/);
  assert.match(migration, /create unique index if not exists area_chronicle_entries_one_argument_outcome[\s\S]*where challenge_id is not null/);
});

test("resolving an exchange writes its source challenge into the Chronicle", () => {
  assert.match(migration, /published_at, challenge_id/);
  assert.match(migration, /v_title, v_body, 'outcome', 'published', v_user_id, now\(\), v_challenge\.id/);
  assert.match(migration, /grant execute on function public\.resolve_argument_challenge\(uuid, text\) to authenticated/);
});

test("the argument yard shows real linked outcomes and respects blocks", () => {
  assert.match(page, /area_chronicle_entries/);
  assert.match(page, /challenge:argument_challenges!area_chronicle_entries_challenge_id_fkey/);
  assert.match(page, /recentOutcomes=/);
  assert.match(page, /blockedSet\.has\(source\.challenger_id\)/);
  assert.match(page, /blockedSet\.has\(source\.challenged_id\)/);
  assert.match(board, /Recently settled/);
  assert.match(board, /Read the record/);
  assert.match(board, /Return to exchange/);
  assert.match(board, /No history is invented/);
});

test("Chronicle outcomes link back to the original exchange", () => {
  assert.match(chronicle, /challenge_id: string \| null/);
  assert.match(chronicle, /challenge:argument_challenges!area_chronicle_entries_challenge_id_fkey\(post_id\)/);
  assert.match(chronicle, /Gbas Gbos outcome/);
  assert.match(chronicle, /OPEN THE ORIGINAL EXCHANGE/);
});
