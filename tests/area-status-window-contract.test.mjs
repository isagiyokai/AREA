import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/status-window.tsx", import.meta.url), "utf8");

test("Status does not steal focus on initial page mount", () => {
  assert.match(source, /const wasOpen = useRef\(false\)/);
  assert.match(source, /if \(!open\) \{\s*if \(wasOpen\.current\) triggerRef\.current\?\.focus\(\);\s*wasOpen\.current = false;/);
  assert.match(source, /wasOpen\.current = true;\s*const dialog = dialogRef\.current;/);
});

test("Status still restores focus to its launcher after the dialog closes", () => {
  assert.match(source, /if \(wasOpen\.current\) triggerRef\.current\?\.focus\(\)/);
});


const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("Status wallet stays compact and page shortcuts close the window", () => {
  assert.doesNotMatch(source, /compact \/>\\n\s*<button/);
  assert.match(source, /compact \/>[\r\n]+\s*<button/);
  assert.match(source, /onClick=\{\(\) => \{ setOpen\(false\); router\.push\("\/wallet"\); \}\}/);
  assert.match(source, /Link href="\/leaderboard" onClick=\{\(\) => setOpen\(false\)\}/);
  assert.match(source, /Link href=\{"\/u\/" \+ encodeURIComponent\(citizen\?\.username \|\| ""\)\} onClick=\{\(\) => setOpen\(false\)\}/);
  assert.match(css, /\.area-status-window\.is-wallet-view\{width:min\(460px,calc\(100vw - 28px\)\);max-height:min\(74vh,640px\);overflow:hidden\}/);
  assert.doesNotMatch(css, /width:min\(760px/);
  assert.doesNotMatch(css, /max-height:92vh/);
});
