import type { Metadata } from "next";
import "./globals.css";
import "./citizen-guide.css";
import SiteNavigation from "@/components/site-navigation";
import CitizenGuide from "@/components/citizen-guide";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "AREA — A Nigerian Digital Society",
  description: "Your people. Your streets. Your AREA.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const { data: { user } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const { count: unreadNotifications } = supabase && user
    ? await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", user.id).is("read_at", null)
    : { count: 0 };
  return (
    <html lang="en">
      <body>
        <SiteNavigation signedIn={!!user} unreadCount={unreadNotifications ?? 0} />
        <CitizenGuide signedIn={!!user} />
        <div id="main-content" tabIndex={-1}>{children}</div>
      </body>
    </html>
  );
}
