import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [callback, signup, authRedirect, hook, feedback, followSource, membership, host] = await Promise.all([
 read("../src/app/auth/callback/route.ts"), read("../src/app/signup/page.tsx"),
 read("../src/lib/auth-redirect-url.ts"), read("../src/lib/use-area-action-state.ts"),
 read("../src/components/area-action-feedback.tsx"), read("../src/components/follow-button.tsx"),
 read("../src/components/community-membership-button.tsx"), read("../src/components/event-host-controls.tsx")
]);

test("signup confirmation uses the canonical production origin and the intended callback", () => {
 assert.match(authRedirect,/NEXT_PUBLIC_SITE_URL/);
 assert.match(authRedirect,/getAuthCallbackUrl/);
 assert.match(signup,/emailRedirectTo: getAuthCallbackUrl\(window\.location\.origin\)/);
 assert.match(callback,/getPublicSiteOrigin\(requestUrl\.origin\)/);
 assert.match(callback,/exchangeCodeForSession\(code\)/);
 assert.match(callback,/verifyOtp\(\{ token_hash: tokenHash!, type: otpType! \}\)/);
 assert.match(callback,/callbackOtpTypes = \["signup", "email", "recovery", "invite", "magiclink", "email_change"\]/);
 assert.match(callback,/safeNextPath/);
 assert.match(callback,/new URL\(next, appOrigin\)/);
 assert.match(signup,/sign you in automatically/i);
 assert.doesNotMatch(signup,/confirm your account, then sign in/i);
});

test("shared action state exposes idle, pending, success and error with accessible feedback", () => {
 assert.match(hook,/"idle" \| "pending" \| "success" \| "error"/);
 assert.match(hook,/const begin = useCallback/);
 assert.match(hook,/const succeed = useCallback/);
 assert.match(hook,/const fail = useCallback/);
 assert.match(feedback,/role=\{state\.status === "error" \? "alert" : "status"\}/);
 assert.match(feedback,/aria-live=/);
});

test("follow, membership and event-host actions use shared feedback and prevent repeat submissions", () => {
 for (const source of [followSource,membership,host]) {
  assert.match(source,/useAreaActionState/);
  assert.match(source,/AreaActionFeedback/);
  assert.match(source,/action\.busy/);
  assert.match(source,/action\.succeed/);
  assert.match(source,/action\.fail/);
 }
});
