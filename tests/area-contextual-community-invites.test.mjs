import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261224131607_area_contextual_community_invites.sql", import.meta.url), "utf8");
const page = await readFile(new URL("../src/app/society/invite/[token]/page.tsx", import.meta.url), "utf8");
const accept = await readFile(new URL("../src/components/community-invite-accept.tsx", import.meta.url), "utf8");

test("invite preview validates the bearer token and only returns a live invitation's public community identity", () => {
  assert.ok(migration.includes("char_length(p_invite_token) <> 48"));
  assert.ok(migration.includes("p_invite_token !~ '^[a-f0-9]{48}$'"));
  assert.ok(migration.includes("extensions.digest(convert_to(p_invite_token, 'UTF8'), 'sha256')"));
  assert.ok(migration.includes("i.revoked_at is null"));
  assert.ok(migration.includes("i.expires_at > now()"));
  assert.ok(migration.includes("i.uses_count < i.max_uses"));
  assert.ok(migration.includes("c.name"));
  assert.ok(migration.includes("c.slug"));
  assert.ok(migration.includes("c.description"));
  assert.ok(!migration.includes("returns table(token_hash"));
  assert.ok(migration.includes("set search_path = ''"));
  assert.ok(migration.includes("grant execute on function public.preview_area_community_invite(text) to anon, authenticated"));
});

test("the invitation page resolves its preview server-side without reading private posts or members", () => {
  assert.ok(page.includes('rpc("preview_area_community_invite"'));
  assert.ok(page.includes("preview={preview}"));
  assert.ok(page.includes("signedIn={signedIn}"));
  assert.ok(!page.includes('from("posts")'));
  assert.ok(!page.includes('from("area_community_members")'));
});

test("valid invitations explain the destination; invalid invitations cannot be accepted", () => {
  assert.ok(accept.includes("You've been invited into"));
  assert.ok(accept.includes("preview.community_description"));
  assert.ok(accept.includes("preview.founder_username"));
  assert.ok(accept.includes("This invitation has closed."));
  assert.ok(accept.includes("if(!preview)return"));
  assert.ok(accept.includes('rpc("redeem_area_community_invite"'));
  assert.ok(accept.includes('router.replace("/society/"+encodeURIComponent(preview.community_slug))'));
  assert.ok(accept.includes("already a member"));
});

test("signed-out invitees return to the exact invitation after authentication", () => {
  assert.ok(accept.includes('"/login?next="+encodeURIComponent("/society/invite/"+token)'));
  assert.ok(accept.includes('signedIn?"Accept invitation ↗":"Sign in to accept ↗"'));
});
