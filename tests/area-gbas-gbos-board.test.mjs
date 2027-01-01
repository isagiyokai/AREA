import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [page, board, css, feed] = await Promise.all([
  readFile(new URL("../src/app/gbas-gbos/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/gbas-gbos-board.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/globals.css", import.meta.url), "utf8"),
  readFile(new URL("../src/components/feed.tsx", import.meta.url), "utf8"),
]);

test("Gbas Gbos cards distinguish a participant's exchange from a public thread", () => {
  assert.match(page, /currentUserId=user\?\.id\?\?null/);
  assert.match(page, /currentUserId=\{currentUserId\}/);
  assert.match(board, /currentUserId:string\|null/);
  assert.match(board, /isParticipant=currentUserId===c\.challenger_id\|\|currentUserId===c\.challenged_id/);
  assert.match(board, /YOUR EXCHANGE/);
  assert.match(board, /PUBLIC THREAD/);
});

test("Gbas Gbos cards explain the live state and closing window", () => {
  assert.match(board, /LIVE EXCHANGE/);
  assert.match(board, /AWAITING RESPONSE/);
  assert.match(board, /new Intl\.DateTimeFormat\("en-NG"/);
  assert.match(board, /Invitation expires/);
  assert.match(board, /Open until resolved/);
  assert.match(page, /status\.eq\.active,and\(status\.eq\.pending,expires_at\.gt\.\$\{now\}\)/);
  assert.doesNotMatch(page, /\.gt\("expires_at",new Date\(\)\.toISOString\(\)\)/);
  assert.doesNotMatch(board, /OLDER INVITATION/);
});

test("Gbas Gbos cards provide an action appropriate to the viewer", () => {
  assert.match(board, /Return to your exchange/);
  assert.match(board, /Open conversation/);
  assert.match(css, /\.spar-card-context/);
});

test("Street distinguishes pending invitation expiry from an active exchange", () => {
  assert.match(feed, /Live exchange/);
  assert.match(feed, /Awaiting response/);
  assert.match(feed, /Invitation expires/);
  assert.match(css, /\.challenge-card-main small\{font-size:10px;line-height:1\.4;color:var\(--muted\)\}/);
  assert.match(feed, /Open until resolved/);
  assert.match(feed, /Accept invitation/);
  assert.doesNotMatch(feed, /Accept old invite|Older invitation/);
  assert.match(feed, /const \[clientNow,setClientNow\]=useState<number\|null>\(null\)/);
  assert.match(feed, /useEffect\(\(\)=>\{setClientNow\(Date\.now\(\)\);\},\[\]\)/);
  assert.match(feed, /invitationExpired=c\.status==="pending"&&clientNow!==null/);
  assert.match(feed, /Date\.now\(\)>=new Date\(challenge\.expires_at\)\.getTime\(\)/);
  assert.match(feed, /setClientNow\(Date\.now\(\)\)/);
  assert.match(feed, /This invitation has expired\. It can no longer be accepted or declined\./);
});
