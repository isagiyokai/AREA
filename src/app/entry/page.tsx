import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AreaEntryFlow from "@/components/area-entry-flow";
export const dynamic = "force-dynamic";

export default async function EntryPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: isAdmin } = await supabase.rpc("is_area_admin_profile", { p_user_id: user.id });
  if (isAdmin) redirect("/");

  const { data: profile } = await supabase.from("profiles").select("area_entry_tier").eq("id", user.id).maybeSingle();
  if (profile?.area_entry_tier) redirect("/");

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
      <AreaEntryFlow />
      <footer className="site-footer">
        <span>AREA / ENTRY</span><span>Different starts. Shared society.</span><Link href="/">Back to AREA ↗</Link>
      </footer>
    </main>
  );
}
