import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/status-window.tsx", import.meta.url), "utf8");

test("Status does not steal focus on initial page mount", () => {
  assert.match(source, /const wasOpen = useRef\\(false\\)/);
  assert.match(source, /if \\(!open\\) \\{\\s*if \\(wasOpen\\.current\\) triggerRef\\.current\\?\\.focus\\(\\);\\s*wasOpen\\.current = false;/);
  assert.match(source, /wasOpen\\.current = true;\\s*const dialog = dialogRef\\.current;/);
});

test("Status still restores focus to its launcher after the dialog closes", () => {
  assert.match(source, /if \\(wasOpen\\.current\\) triggerRef\\.current\\?\\.focus\\(\\)/);
});
