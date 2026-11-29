import type { Metadata } from "next";
import "./globals.css";
import SiteNavigation from "@/components/site-navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "AREA — A Nigerian Digital Society",
  description: "Your people. Your streets. Your AREA.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const { data: { user } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  return (
    <html lang="en">
      <body>
        <SiteNavigation signedIn={!!user} />
        <div id="main-content" tabIndex={-1}>{children}</div>
      </body>
    </html>
  );
}
