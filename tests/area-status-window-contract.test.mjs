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

test("Status keeps a compact AC summary and navigates directly to full pages", () => {
  assert.doesNotMatch(source, /AcWalletPanel|is-wallet-view|area-status-wallet-view|setView|useRouter|router\.push/);
  assert.match(source, /AVAILABLE AC/);
  assert.ok(source.includes('<Link href="/wallet" className="area-status-wallet-open" onClick={() => setOpen(false)}>Manage wallet ↗</Link>'));
  assert.ok(source.includes('<Link href="/leaderboard" onClick={() => setOpen(false)}>Rankings ↗</Link>'));
  assert.match(source, /Link href=\{"\/u\/" \+ encodeURIComponent\(citizen\?\.username \|\| ""\)\} onClick=\{\(\) => setOpen\(false\)\}/);
  assert.match(css, /\.area-status-window\{width:min\(560px,100%\)/);
  assert.doesNotMatch(css, /area-status-window\.is-wallet-view|area-status-wallet-view/);
});


test("Status refreshes its live wallet and progression summary whenever reopened", () => {
  assert.match(source, /useEffect\(\(\) => \{ if \(open\) void loadStatus\(\); \}, \[open, loadStatus\]\)/);
});

test("Status reports failed refreshes and offers an explicit retry", () => {
  assert.match(source, /const \[statusError, setStatusError\] = useState\(""/);
  assert.match(source, /catch \(reason\)/);
  assert.match(source, /finally \{\s*setLoading\(false\);\s*\}/);
  assert.match(source, /Some citizen details could not be refreshed/);
  assert.match(source, /onClick=\{\(\) => void loadStatus\(\)\}/);
  assert.match(css, /\.area-status-error/);
});

test("Status window expands out of the drone position and respects reduced motion", () => {
  assert.match(css, /area-status-window-arrive/);
  assert.match(css, /transform-origin:bottom right/);
  assert.match(css, /translate\(calc\(50vw - 51px - 50%\),calc\(50vh - 51px - 50%\)\) scale\(\.08\)/);
  assert.match(css, /translate\(calc\(50vw - 34px - 50%\),calc\(50vh - 106px - 50%\)\) scale\(\.08\)/);
  assert.match(css, /area-status-backdrop-arrive/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.area-status-backdrop,\.area-status-window/);
});
