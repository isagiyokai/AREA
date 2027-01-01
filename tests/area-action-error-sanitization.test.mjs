import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("shared action feedback never exposes raw provider or database exception messages", async () => {
  const hook = await readFile(new URL("../src/lib/use-area-action-state.ts", import.meta.url), "utf8");
  assert.ok(hook.includes("const fail = useCallback((_error: unknown, fallback: string) => {"));
  assert.ok(hook.includes('setState({ status: "error", message: fallback })'));
  assert.ok(!hook.includes("error.message"));
});
