import type { Metadata } from "next";
import "./globals.css";
import SiteNavigation from "@/components/site-navigation";
import AreaServiceWorker from "@/components/area-service-worker";
import AreaInstallManager from "@/components/area-install-manager";
import { createClient } from "@/lib/supabase/server";
import { isExpectedNoSessionError, throwAreaLoadError } from "@/lib/area-load-error";

export const metadata: Metadata = {
  title: "AREA — A Nigerian Digital Society",
  description: "Your people. Your streets. Your AREA.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/area-icon.svg", apple: "/area-icon.svg" },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "AREA" },
};

export const viewport = { themeColor: "#10110f", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  if(!supabase)throw new Error("AREA could not connect to your account services. Refresh to try again.");
  const { data: { user },error:authError } = await supabase.auth.getUser();
  if(authError&&!isExpectedNoSessionError(authError))throwAreaLoadError(authError,"your account session");
  const { count: unreadNotifications,error:unreadError } = user
    ? await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", user.id).is("read_at", null)
    : { count: 0,error:null };
  const unreadCount = user&&unreadError ? null : unreadNotifications??0;
  return (
    <html lang="en">
      <body>
        <AreaServiceWorker />
        <AreaInstallManager />
        <SiteNavigation signedIn={!!user} unreadCount={unreadCount} />
        <div id="main-content" tabIndex={-1}>{children}</div>
      </body>
    </html>
  );
}
