import type { createClient } from "@/lib/supabase/server";

type AreaSupabaseClient = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export async function getAreaBlockedUserIds(supabase: AreaSupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("blocked_user_id")
    .eq("user_id", userId);

  return {
    blockedUserIds: error ? [] : (data ?? []).map((row) => row.blocked_user_id),
    error,
  };
}
