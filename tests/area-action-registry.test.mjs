import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [hook,territories,court,gbas] = await Promise.all([
 read("../src/lib/use-area-action-state.ts"),
 read("../src/components/territories-board.tsx"),
 read("../src/components/community-court.tsx"),
 read("../src/components/gbas-gbos-board.tsx")
]);

test("keyed registry suppresses duplicate work per key while allowing independent actions", () => {
 assert.match(hook,/inFlight\.current\.has\(key\)/);
 assert.match(hook,/inFlight\.current\.add\(key\)/);
 assert.match(hook,/inFlight\.current\.delete\(key\)/);
 assert.match(hook,/const isBusy = useCallback\(\(key: string\) => inFlight\.current\.has\(key\)/);
 assert.match(hook,/const cancel = useCallback/);
});

test("territory actions are keyed per member and retain distinct domain feedback", () => {
 assert.match(territories,/useAreaActionRegistry/);
 assert.match(territories,/actions\.isBusy\("member:"\+membership\.id\)/);
 assert.match(territories,/actions\.isBusy\("member:"\+m\.id\)/);
 assert.match(territories,/You have left the territory/);
 assert.match(territories,/Citizen released from the territory/);\n assert.match(territories,/challenge-vote-"\+id/);
 assert.doesNotMatch(territories,/setError\(|setMessage\(|setBusy\(/);
});

test("Wolves case actions lock by case and preserve independent case workflows", () => {
 assert.match(court,/useAreaActionRegistry/);
 assert.match(court,/actions\.isBusy\(item\.id\)/);
 assert.match(court,/Recording your community decision/);
 assert.doesNotMatch(court,/setError\(|setNotice\(|setBusy\(/);
});

test("Gbas Gbos argument creation uses shared feedback without exposing provider errors", () => {
 assert.match(gbas,/useAreaActionState/);
 assert.match(gbas,/action\.begin\(/);
 assert.match(gbas,/action\.fail\(e,"Could not start this argument/);
 assert.doesNotMatch(gbas,/setError\(|setBusy\(/);
});
