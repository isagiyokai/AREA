import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AreaEntryFlow from "@/components/area-entry-flow";
import { isExpectedNoSessionError, throwAreaLoadError } from "@/lib/area-load-error";
export const dynamic = "force-dynamic";

export default async function EntryPage() {
  const supabase = await createClient();
  if (!supabase) throw new Error("We couldn't connect to AREA entry. Refresh to try again.");
  const { data: { user },error:authError } = await supabase.auth.getUser();
  if(authError&&!isExpectedNoSessionError(authError))throwAreaLoadError(authError,"your account session");
  if (!user) redirect("/login");

  const { data: isAdmin,error:adminError } = await supabase.rpc("is_area_admin_profile", { p_user_id: user.id });
  throwAreaLoadError(adminError,"your entry permissions");
  if (isAdmin) redirect("/");

  const { data: entryState, error: entryStateError } = await supabase.rpc("get_area_entry_state");
  throwAreaLoadError(entryStateError,"your entry progress");

  return (
    <main className="shell entry-shell">
      <header className="top">
        <Link href="/" className="brand">AREA<span>.</span></Link>
        <div className="account-top-links">
          <form action="/auth/signout" method="post"><button className="text-action" type="submit">Sign out</button></form>
        </div>
      </header>
      <section className="entry-masthead">
        <span className="eyebrow">AREA / YOUR ENTRY</span>
        <h1>Every story<br /><em>starts somewhere.</em></h1>
        <p>A quick instinct check. An ability only you know. Then one genuine roll of the dice decides your starting class.</p>
      </section>
      <div className="section-rule"><span>YOUR FIRST MOMENTS</span><span>ONE SHARED AREA</span></div>
      <AreaEntryFlow initialState={entryState ? (entryState as { awakening?: { ability_key: string; ability_name: string; ability_description: string } | null; roll?: { already_rolled?: boolean; area_class: "slums" | "lapo" | "nepo"; area_grade: string; starting_ac: number; encounter?: { reward_ac: number; title: string; description: string } | null } | null }) : undefined} />
      <footer className="site-footer">
        <span>AREA / ENTRY</span><span>Different starts. Shared society.</span><Link href="/">Back to AREA ↗</Link>
      </footer>
    </main>
  );
}
