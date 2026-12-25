import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  ApplicationServer,
  exportApplicationServerKey,
  exportVapidKeys,
  generateVapidKeys,
  importVapidKeys,
  PushMessageError,
  Urgency,
} from "jsr:@negrel/webpush@0.5.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const secretMap = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const serviceKey = secretMap.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !serviceKey) throw new Error("AREA push server credentials are unavailable.");
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

type Config = { webhook_secret: string; vapid_keys: JsonWebKeyPair | null };
type JsonWebKeyPair = { privateKey: JsonWebKey; publicKey: JsonWebKey };
type PushSubscriptionRow = { endpoint: string; subscription: { endpoint: string; keys: { auth: string; p256dh: string } } };
type NotificationRow = {
  id: string; recipient_id: string; actor_id: string | null; notification_type: string; post_id: string | null; event_id: string | null;
  challenge_id: string | null; community_case_id: string | null; chronicle_entry_id: string | null;
  read_at: string | null;
};

async function getConfig(): Promise<Config> {
  const { data, error } = await admin.rpc("area_push_get_config");
  if (error || !data) throw new Error("AREA push configuration could not be loaded.");
  return data as Config;
}

async function getVapidKeys(config: Config): Promise<{ keys: CryptoKeyPair; publicKey: string }> {
  let stored = config.vapid_keys;
  if (!stored) {
    const generated = await generateVapidKeys({ extractable: true });
    const exported = await exportVapidKeys(generated) as JsonWebKeyPair;
    const { data, error } = await admin.rpc("area_push_save_vapid_keys", { p_keys: exported });
    if (error || !data) throw new Error("AREA could not initialise its push identity.");
    stored = data as JsonWebKeyPair;
  }
  const keys = await importVapidKeys(stored, { extractable: true });
  return { keys, publicKey: await exportApplicationServerKey(keys) };
}

type PreferenceKey = "social_enabled" | "arguments_enabled" | "community_enabled" | "chronicle_enabled" | "connections_enabled";

function preferenceColumn(type: string): PreferenceKey {
  if (type.startsWith("argument_") || type.includes("challenge") || type.includes("escalation")) return "arguments_enabled";
  if (type.startsWith("community_")) return "community_enabled";
  if (type.startsWith("chronicle_")) return "chronicle_enabled";
  if (type === "starter_introduction" || type.startsWith("connection_") || type.startsWith("introduction_")) return "connections_enabled";
  return "social_enabled";
}

function notificationCopy(type: string, event: { id: string; title: string } | null): { title: string; body: string; url: string } {
  if (type === "event_reminder" && event) {
    return { title: "Your gathering is coming up", body: `${event.title} starts within 24 hours.`, url: `/events#event-${event.id}` };
  }
  if (type === "event_rsvp" && event) {
    return { title: "Someone is coming", body: `A citizen is going to ${event.title}.`, url: `/events#event-${event.id}` };
  }
  if (type === "event_update" && event) {
    return { title: "Gathering updated", body: `${event.title} has new details. Check before you go.`, url: `/events#event-${event.id}` };
  }
  if (type === "event_cancelled" && event) {
    return { title: "Gathering cancelled", body: `${event.title} has been cancelled by its host.`, url: `/events#event-${event.id}` };
  }
  if (type.startsWith("argument_") || type.includes("challenge") || type.includes("escalation")) {
    return { title: "Gbas Gbos moved", body: "An exchange you're part of has new activity.", url: "/gbas-gbos" };
  }
  if (type.startsWith("community_join_")) {
    return { title: "Community update", body: "A community request or membership has changed.", url: "/communities" };
  }
  if (type.startsWith("community_case_")) {
    return { title: "Wolves update", body: "A community case you're involved in has moved.", url: "/wolves" };
  }
  if (type.startsWith("chronicle_")) {
    return { title: "The Chronicle changed", body: "A decision or story you follow has moved.", url: "/chronicle" };
  }
  if (type === "starter_introduction") {
    return { title: "A new connection is waiting", body: "AREA has an introduction for you.", url: "/explore" };
  }
  if (type === "grade_promotion") {
    return { title: "Your standing changed", body: "Your new grade is part of your AREA record.", url: "/account" };
  }
  if (type === "new_post") {
    return { title: "New post from someone you follow", body: "Open the Street to catch up.", url: "/" };
  }
  if (type === "direct_message") {
    return { title: "New message", body: "Someone sent you a message.", url: "/messages" };
  }
  if (type === "post_reply" || type === "quote_post") {
    return { title: "Your conversation moved", body: "Someone responded to a conversation you're part of.", url: "/#feed" };
  }
  return { title: "Something happened in AREA", body: "You have new activity waiting.", url: "/account" };
}

async function handleNotification(notificationId: string): Promise<Response> {
  const { data: notification, error } = await admin.from("notifications")
    .select("id,recipient_id,actor_id,notification_type,post_id,event_id,challenge_id,community_case_id,chronicle_entry_id,read_at")
    .eq("id", notificationId).maybeSingle();
  if (error) throw error;
  if (!notification || notification.read_at) return Response.json({ ok: true, skipped: "missing_or_read" });

  const row = notification as NotificationRow;
  const { data: event, error: eventError } = row.event_id
    ? await admin.from("area_events").select("id,title,community_id").eq("id", row.event_id).maybeSingle()
    : { data: null, error: null };
  if (eventError) throw eventError;
  const category = row.notification_type.startsWith("event_")
    ? (event?.community_id ? "community_enabled" : "social_enabled")
    : preferenceColumn(row.notification_type);
  const { data: preferences, error: preferenceError } = await admin.from("area_notification_preferences")
    .select("social_enabled,arguments_enabled,community_enabled,chronicle_enabled,connections_enabled")
    .eq("user_id", row.recipient_id).maybeSingle();
  if (preferenceError) throw preferenceError;
  if (preferences && preferences[category] === false) return Response.json({ ok: true, skipped: "preference_off" });

  const { data: subscriptions, error: subscriptionError } = await admin.rpc("area_push_get_subscriptions", { p_user_id: row.recipient_id });
  if (subscriptionError) throw subscriptionError;
  if (!Array.isArray(subscriptions) || subscriptions.length === 0) return Response.json({ ok: true, skipped: "no_subscriptions" });

  const config = await getConfig();
  if (!config.vapid_keys) return Response.json({ ok: true, skipped: "push_not_initialised" });
  const vapidKeys = await importVapidKeys(config.vapid_keys, { extractable: true });
  const appServer = await ApplicationServer.new({ contactInformation: "https://area-woad.vercel.app", vapidKeys });
  const copy = notificationCopy(row.notification_type, event ? { id: event.id, title: event.title } : null);
  const payload = JSON.stringify({
    title: copy.title,
    body: copy.body,
    url: row.post_id ? `/p/${row.post_id}` : copy.url,
    tag: row.notification_type === "new_post" && row.actor_id ? `area-follow-post-${row.actor_id}` : `area-${row.id}`,
  });

  const results = await Promise.allSettled((subscriptions as PushSubscriptionRow[]).map(async (entry) => {
    try {
      await appServer.subscribe(entry.subscription).pushTextMessage(payload, {
        ttl: 3600,
        urgency: row.notification_type.startsWith("argument_") ? Urgency.High : Urgency.Normal,
      });
    } catch (error) {
      if (error instanceof PushMessageError && error.isGone()) {
        await admin.rpc("area_push_remove_endpoint", { p_endpoint: entry.endpoint });
        return;
      }
      throw error;
    }
  }));
  const failures = results.filter(result => result.status === "rejected").length;
  return Response.json({ ok: true, sent: results.length - failures, failed: failures });
}

async function handleUserAction(req: Request, body: Record<string, unknown>): Promise<Response> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Sign in to manage push notifications." }, { status: 401 });
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return Response.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  const userId = auth.user.id;
  const action = body.action;

  if (action === "public-key") {
    const config = await getConfig();
    const { publicKey } = await getVapidKeys(config);
    return Response.json({ publicKey });
  }
  if (action === "subscribe") {
    const subscription = body.subscription as PushSubscriptionRow["subscription"] | undefined;
    if (!subscription?.endpoint?.startsWith("https://") || !subscription.keys?.auth || !subscription.keys?.p256dh) {
      return Response.json({ error: "The browser returned an invalid push subscription." }, { status: 400 });
    }
    const { error } = await admin.rpc("area_push_upsert_subscription", {
      p_user_id: userId, p_endpoint: subscription.endpoint, p_subscription: subscription,
    });
    if (error) throw error;
    return Response.json({ ok: true });
  }
  if (action === "unsubscribe") {
    const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
    if (!endpoint.startsWith("https://")) return Response.json({ error: "Invalid push endpoint." }, { status: 400 });
    const { error } = await admin.rpc("area_push_delete_subscription", { p_user_id: userId, p_endpoint: endpoint });
    if (error) throw error;
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Unknown AREA push action." }, { status: 400 });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405, headers: corsHeaders });
  try {
    const body = await req.json() as Record<string, unknown>;
    const hookSecret = req.headers.get("x-area-push-hook");
    if (hookSecret) {
      const config = await getConfig();
      if (hookSecret !== config.webhook_secret) return Response.json({ error: "Unauthorised webhook." }, { status: 401, headers: corsHeaders });
      const notificationId = typeof body.notification_id === "string" ? body.notification_id : "";
      if (!notificationId) return Response.json({ error: "Missing notification ID." }, { status: 400, headers: corsHeaders });
      const response = await handleNotification(notificationId);
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
      return new Response(response.body, { status: response.status, headers });
    }
    const response = await handleUserAction(req, body);
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
  } catch (error) {
    console.error("AREA web push failed", error);
    return Response.json({ error: "AREA could not complete that push action. Please try again." }, { status: 500, headers: corsHeaders });
  }
});
