import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("signed-in citizens see real grade progress instead of guest onboarding", () => {
  assert.match(home, /from\("area_grade_promotion_progress"\)/);
  assert.match(home, /YOUR NEXT MOVE/);
  assert.match(home, /promotionProgress\.next_grade/);
  assert.match(home, /promotionProgress\.progress_percent/);
  assert.match(home, /promotionProgress\.qualified_posts/);
  assert.match(home, /promotionProgress\.distinct_responders/);
  assert.match(home, /promotionProgress\.is_paused/);
  assert.match(home, /AC cannot buy this progress/);
});

test("owner sees the owner console, not citizen grade progression", () => {
  assert.match(home, /signedIn \? isAreaAdmin \?/);
  assert.match(home, /href="\/fsocietyelliot"/);
});

test("guests retain the fair entry explanation and a direct signup route", () => {
  assert.match(home, /NEW AROUND HERE\?/);
  assert.match(home, /let one fair roll decide your starting class/);
  assert.match(home, /href="\/signup"/);
});

test("navigation rail indices are sequential for signed-in and guest layouts", () => {
  assert.match(home, /href="\/wolves"><span>05<\/span> Community court/);
  assert.match(home, /href="\/bookmarks"><span>06<\/span> Saved posts/);
  assert.match(home, /signedIn\?"09":"06"/);
  assert.match(home, /signedIn\?"13":"10"/);
});

test("grade progress is accessible, responsive and respects reduced motion", () => {
  assert.match(home, /role="progressbar"/);
  assert.match(css, /\.rail-progress-track>span\{display:block;height:100%;background:var\(--accent\)/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.rail-progress-track>span\{transition:none\}\}/);
});


test("citizens without an active next-grade row still see their current grade", () => {
  assert.match(home, /select\("area_entry_tier,area_class,area_grade"\)/);
  assert.match(home, /citizenGrade \?/);
  assert.match(home, /CURRENT GRADE \/ \{citizenGrade\.toUpperCase\(\)\}/);
  assert.match(home, /Your next milestone will appear here when one is available/);
});
