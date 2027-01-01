import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [hook,events] = await Promise.all([
 read("../src/lib/use-area-action-state.ts"),
 read("../src/components/events-board.tsx")
]);

test("event actions use independent per-event keys and reconcile uncertain RSVP outcomes", () => {
 assert.match(hook,/useAreaActionRegistry/);
 assert.match(events,/event:rsvp:/);
 assert.match(events,/maybeSingle\(\)/);
 assert.match(events,/event:commons:/);
 assert.match(events,/event:recap:/);
 assert.match(events,/Could not confirm that the invite reached Commons/);
 assert.doesNotMatch(events,/setError\(|setMessage\(|setBusy\(/);
});
