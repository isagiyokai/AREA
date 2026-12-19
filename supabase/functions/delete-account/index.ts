import { withSupabase } from "npm:@supabase/server@1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const handler = withSupabase({ auth: "user" }, async (req, ctx) => {
  const json = (body: Record<string, unknown>, status = 200) =>
    Response.json(body, { status, headers: corsHeaders });

  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405);

  const userId = ctx.userClaims?.id;
  const claims = ctx.jwtClaims as { auth_time?: number } | null;
  const authTime = Number(claims?.auth_time ?? 0);
  const now = Math.floor(Date.now() / 1000);

  if (!userId) return json({ ok: false, error: "Your session could not be verified." }, 401);
  if (!authTime || now - authTime > 300 || authTime > now + 60) {
    return json({ ok: false, error: "For safety, confirm your password again before deleting your account." }, 403);
  }

  let body: { confirmation?: string };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "Invalid deletion request." }, 400);
  }
  if (body.confirmation !== "DELETE") {
    return json({ ok: false, error: "Type DELETE to confirm this action." }, 400);
  }

  const { data: preflight, error: preflightError } = await ctx.supabase.rpc("get_my_account_deletion_preflight");
  if (preflightError) {
    console.error("Account deletion preflight failed", preflightError);
    return json({ ok: false, error: "AREA could not check your account yet. Please try again." }, 500);
  }
  if (!preflight?.ok) {
    return json({ ok: false, blockers: preflight?.blockers ?? [] }, 409);
  }

  const { data: ownedObjects, error: objectsError } = await ctx.supabase.rpc("get_my_account_storage_objects");
  if (objectsError) {
    console.error("Account deletion storage listing failed", objectsError);
    return json({ ok: false, error: "AREA could not prepare your uploaded files for deletion." }, 500);
  }

  const grouped = new Map<string, string[]>();
  for (const object of (ownedObjects ?? []) as Array<{ bucket_id: string | null; name: string | null }>) {
    if (!object.bucket_id || !object.name) continue;
    const paths = grouped.get(object.bucket_id) ?? [];
    paths.push(object.name);
    grouped.set(object.bucket_id, paths);
  }

  for (const [bucket, paths] of grouped) {
    for (let index = 0; index < paths.length; index += 100) {
      const { error } = await ctx.supabaseAdmin.storage.from(bucket).remove(paths.slice(index, index + 100));
      if (error) {
        console.error("Account deletion storage cleanup failed", { bucket, error });
        return json({ ok: false, error: "AREA could not remove all uploaded files. Nothing else was deleted; please retry." }, 500);
      }
    }
  }

  const { data: prepared, error: prepareError } = await ctx.supabase.rpc("prepare_my_account_deletion");
  if (prepareError) {
    console.error("Account deletion preparation failed", prepareError);
    return json({ ok: false, error: "AREA could not safely prepare your account for deletion. Please retry." }, 500);
  }
  if (!prepared?.ok) {
    return json({ ok: false, blockers: prepared?.blockers ?? [] }, 409);
  }

  const { error: deleteError } = await ctx.supabaseAdmin.auth.admin.deleteUser(userId);
  if (deleteError) {
    console.error("Auth user deletion failed after preparation", deleteError);
    return json({ ok: false, error: "Your account is prepared but could not be fully deleted yet. Sign in again and retry; your balance and historical records are safe." }, 500);
  }

  return json({ ok: true });
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const response = await handler(req);
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch (error) {
    console.error("Account deletion request failed", error);
    return Response.json({ ok: false, error: "AREA could not complete account deletion. Please retry." }, { status: 500, headers: corsHeaders });
  }
});
