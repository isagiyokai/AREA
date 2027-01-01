import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("shared action feedback never exposes raw provider or database exception messages", async () => {
  const hook = await readFile(new URL("../src/lib/use-area-action-state.ts", import.meta.url), "utf8");
  assert.match(hook, /fail = useCallback\((_error: unknown, fallback: string\)/);
  assert.match(hook, /message: fallback/);
  assert.doesNotMatch(hook, /error\.message/);
});
