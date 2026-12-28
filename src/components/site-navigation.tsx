"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type TouchEvent } from "react";
import StatusWindow from "@/components/status-window";
import { createClient } from "@/lib/supabase/client";

const primary = [
  { href: "/", label: "The street" },
  { href: "/explore", label: "Explore" },
  { href: "/society", label: "Society" },
  { href: "/gbas-gbos", label: "Gbas Gbos" },
  { href: "/wolves", label: "Wolves" },
];
const more = [
  { href: "/society/chat", label: "The Commons", mark: "CM" },
  { href: "/territories", label: "Territories", mark: "TR" },
  { href: "/events", label: "Events", mark: "EV" },
  { href: "/chronicle", label: "Living Chronicle", mark: "CH" },
  { href: "/leaderboard", label: "Leaderboard", mark: "LB" },
  { href: "/wallet", label: "AC wallet", mark: "AC" },
  { href: "/market", label: "AREA Market", mark: "MK" },
  { href: "/messages", label: "Messages", mark: "DM" },
  { href: "/bookmarks", label: "Saved posts", mark: "SV" },
  { href: "/account", label: "Account & notifications", mark: "ME" },
];
const mobileOptions = [...primary.slice(4).map(item => ({ ...item, mark: "WL" })), ...more];

function active(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export default function SiteNavigation({ signedIn, unreadCount }: { signedIn: boolean; unreadCount: number|null }) {
  async function handleSignOut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signingOut) return;
    setSigningOut(true);
    const form = event.currentTarget;
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          try {
            const sb = createClient();
            const { data: { session } } = await sb.auth.getSession();
            if (session?.access_token) {
              await sb.functions.invoke("area-web-push", {
                body: { action: "unsubscribe", endpoint: subscription.endpoint },
                headers: { Authorization: `Bearer ${session.access_token}` },
              });
            }
          } finally {
            await subscription.unsubscribe().catch(() => false);
          }
        }
      }
    } catch {
      // Sign-out must never be blocked by notification cleanup.
    }
    form.submit();
  }

  const pathname = usePathname();
  const [liveUnread, setLiveUnread] = useState<number|null>(unreadCount);
  const [unreadMessages, setUnreadMessages] = useState<number|null>(null);
  const totalUnread=liveUnread===null||unreadMessages===null?null:liveUnread+unreadMessages;
  const [liveNotice, setLiveNotice] = useState<{ message: string; href: string } | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreExpanded, setMoreExpanded] = useState(false);
  const touchStartY = useRef<number | null>(null);
  const moreTriggerRef = useRef<HTMLButtonElement | null>(null);
  const morePanelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setLiveUnread(unreadCount);
  }, [unreadCount]);

  useEffect(() => {
    const badge = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if(totalUnread===null)return;
    if (totalUnread > 0 && badge.setAppBadge) void badge.setAppBadge(totalUnread).catch(() => undefined);
    else if (totalUnread === 0 && badge.clearAppBadge) void badge.clearAppBadge().catch(() => undefined);
  }, [totalUnread]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onPushMessage = (event: MessageEvent) => {
      if (event.data?.type !== "AREA_PUSH") return;
      const payload = event.data.payload ?? {};
      setLiveNotice({
        message: typeof payload.title === "string" ? payload.title : "New activity in AREA",
        href: typeof payload.url === "string" && payload.url.startsWith("/") && !payload.url.startsWith("//") ? payload.url : "/account",
      });
    };
    navigator.serviceWorker.addEventListener("message", onPushMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onPushMessage);
  }, []);

  useEffect(() => {
    if (!signedIn) { setLiveUnread(0); setUnreadMessages(0); return; }
    const sb = createClient();
    let alive = true;
    let channel: ReturnType<typeof sb.channel> | null = null;
    async function refreshCounts() {
      const { data: { user },error:sessionError } = await sb.auth.getUser();
      if (!alive) return;
      if(sessionError){setLiveUnread(null);setUnreadMessages(null);return;}
      if(!user){setLiveUnread(0);setUnreadMessages(0);return;}
      const [notifications, messages] = await Promise.all([
        sb.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", user.id).is("read_at", null),
        sb.from("direct_messages").select("id", { count: "exact", head: true }).eq("recipient_id", user.id).is("read_at", null),
      ]);
      if (!alive) return;
      setLiveUnread(notifications.error?null:notifications.count??0);
      setUnreadMessages(messages.error?null:messages.count??0);
      if (!channel) {
        channel = sb.channel("area-navigation-awareness")
          .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: "recipient_id=eq." + user.id }, payload => {
            if (payload.eventType === "INSERT" && (payload.new as { notification_type?: string }).notification_type !== "direct_message") {
              const type = (payload.new as { notification_type?: string }).notification_type;
              setLiveNotice({ message: type === "new_post" ? "Someone you follow posted" : "New activity in AREA", href: type === "new_post" ? "/" : "/account" });
            }
            void refreshCounts();
          })
          .on("postgres_changes", { event: "*", schema: "public", table: "direct_messages", filter: "recipient_id=eq." + user.id }, payload => {
            if (payload.eventType === "INSERT") setLiveNotice({ message: "New message waiting in your inbox", href: "/messages" });
            void refreshCounts();
          })
          .subscribe();
      }
    }
    void refreshCounts();
    return () => { alive = false; if (channel) void sb.removeChannel(channel); };
  }, [signedIn]);

  useEffect(() => {
    setMoreOpen(false);
    setMoreExpanded(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const firstItem = morePanelRef.current?.querySelector<HTMLElement>("a[href], button:not([disabled])");
    firstItem?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (moreExpanded) setMoreExpanded(false);
        else { setMoreOpen(false); moreTriggerRef.current?.focus(); }
      }
      if (event.key === "Tab") {
        const panel = morePanelRef.current;
        if (!panel) return;
        const focusable = Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
        if (!focusable.length) { event.preventDefault(); return; }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
      if (event.key === "ArrowUp" && event.target instanceof HTMLElement && event.target.closest("#area-mobile-more")) {
        event.preventDefault();
        setMoreExpanded(true);
      }
      if (event.key === "ArrowDown" && event.target instanceof HTMLElement && event.target.closest("#area-mobile-more")) {
        event.preventDefault();
        setMoreExpanded(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [moreOpen, moreExpanded]);

  function handleTouchStart(event: TouchEvent<HTMLElement>) {
    touchStartY.current = event.touches[0]?.clientY ?? null;
  }
  function handleTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = touchStartY.current;
    const end = event.changedTouches[0]?.clientY;
    touchStartY.current = null;
    if (start === null || end === undefined) return;
    const distance = end - start;
    if (distance < -32) setMoreExpanded(true);
    if (distance > 32) setMoreExpanded(false);
  }

  if (pathname.startsWith("/login") || pathname.startsWith("/signup") || pathname.startsWith("/entry")) return null;

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="area-global-header">
        <div className="area-global-inner">
          <Link href="/" className="area-global-brand" aria-label="AREA home">AREA<span>.</span></Link>
          <nav className="area-primary-nav" aria-label="Main navigation">
            {primary.map(item => (
              <Link key={item.href} href={item.href} aria-current={active(pathname, item.href) ? "page" : undefined} className={active(pathname, item.href) ? "is-active" : undefined}>{item.label}</Link>
            ))}
            <details className="area-more-menu" onClick={event => { if ((event.target as HTMLElement).closest("a")) event.currentTarget.open = false; }}>
              <summary aria-label="More sections" aria-haspopup="true">More <span aria-hidden="true">⌄</span></summary>
              <div className="area-more-list">
                {more.map(item => <Link key={item.href} href={item.href} aria-current={active(pathname, item.href) ? "page" : undefined}>{item.label}{item.href === "/messages" && unreadMessages !== null && unreadMessages > 0 && <span className="area-nav-notice" aria-label={`${unreadMessages} unread messages`}>{unreadMessages > 9 ? "9+" : unreadMessages}</span>}{item.href === "/account" && liveUnread !== null && liveUnread > 0 && <span className="area-nav-notice" aria-label={`${liveUnread} unread notifications`}>{liveUnread > 9 ? "9+" : liveUnread}</span>}</Link>)}
              </div>
            </details>
          </nav>
          <div className="area-header-actions">
            {signedIn ? (
              <>
                <Link href="/messages" className={active(pathname, "/messages") ? "is-active" : undefined}>Messages{unreadMessages !== null && unreadMessages > 0 && <span className="area-nav-notice" aria-label={`${unreadMessages} unread messages`}>{unreadMessages > 9 ? "9+" : unreadMessages}</span>}</Link>
                <Link href="/account" className={`area-account-nav ${active(pathname, "/account") ? "is-active" : ""}`}>My account{liveUnread !== null && liveUnread > 0 && <span className="area-nav-notice" aria-label={`${liveUnread} unread notifications`}>{liveUnread > 9 ? "9+" : liveUnread}</span>}</Link>
                <form action="/auth/signout" method="post" onSubmit={handleSignOut}><button type="submit" className="area-signout" disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button></form>
              </>
            ) : <Link href="/login" className="area-signin">Sign in</Link>}
          </div>
        </div>
      </header>
      {liveNotice && <div className="area-live-notice" role="status" aria-live="polite"><Link href={liveNotice.href} onClick={() => setLiveNotice(null)}>{liveNotice.message} ↗</Link><button type="button" onClick={() => setLiveNotice(null)} aria-label="Dismiss notification">×</button></div>}
      <StatusWindow signedIn={signedIn} />
      <nav className="area-mobile-nav" aria-label="Mobile navigation">
        {primary.slice(0, 4).map(item => (
          <Link key={item.href} href={item.href} aria-current={active(pathname, item.href) ? "page" : undefined} className={active(pathname, item.href) ? "is-active" : undefined}>{item.label}</Link>
        ))}
        <button ref={moreTriggerRef} type="button" aria-expanded={moreOpen} aria-controls="area-mobile-more" className={more.some(item => active(pathname, item.href)) || active(pathname, "/wolves") ? "is-active" : undefined} onClick={() => { setMoreOpen(value => !value); setMoreExpanded(false); }}>More <span aria-hidden="true">{moreOpen ? "−" : "+"}</span>{totalUnread !== null && totalUnread > 0 && <span className="area-nav-notice" aria-label={`${totalUnread} unread items`}>{totalUnread > 9 ? "9+" : totalUnread}</span>}</button>
      </nav>
      {moreOpen && (
        <button
          type="button"
          className="area-mobile-more-backdrop"
          aria-label="Close More menu"
          onClick={() => { setMoreOpen(false); setMoreExpanded(false); moreTriggerRef.current?.focus(); }}
        />
      )}
      {moreOpen && (
        <nav
          ref={morePanelRef}
          id="area-mobile-more"
          className={moreExpanded ? "area-mobile-more is-expanded" : "area-mobile-more"}
          aria-label="More AREA sections"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="area-mobile-more-head" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
            <span className="mini-label">{moreExpanded ? "CHOOSE YOUR NEXT STOP · SWIPE DOWN TO DOCK" : "AREA / QUICK ACCESS · SWIPE UP TO EXPAND"}</span>
            {moreExpanded ? <button type="button" onClick={() => setMoreExpanded(false)} aria-expanded="true">Dock ↓</button> : <span className="area-mobile-more-grip" aria-hidden="true" />}
          </div>
          <div className="area-mobile-more-options">
            {mobileOptions.map((item, index) => (
              <Link key={item.href} href={item.href} style={{ animationDelay: `${index * 28}ms` }} className={moreExpanded ? "area-mobile-more-option is-bubble" : "area-mobile-more-option"} onClick={() => { setMoreOpen(false); setMoreExpanded(false); }} aria-current={active(pathname, item.href) ? "page" : undefined}>
                {moreExpanded && <span className="area-mobile-app-mark" aria-hidden="true">{item.mark}</span>}
                <span className="area-mobile-option-label">{item.label}</span>
                {item.href === "/account" && liveUnread !== null && liveUnread > 0 && <span className="area-nav-notice" aria-label={`${liveUnread} unread notifications`}>{liveUnread > 9 ? "9+" : liveUnread}</span>}
              </Link>
            ))}
            {!signedIn && <Link href="/login" className={moreExpanded ? "area-mobile-more-option is-bubble" : "area-mobile-more-option"} onClick={() => { setMoreOpen(false); setMoreExpanded(false); }}>{moreExpanded && <span className="area-mobile-app-mark" aria-hidden="true">IN</span>}<span className="area-mobile-option-label">Sign in</span></Link>}
            {signedIn && <form action="/auth/signout" method="post"><button type="submit" className="area-mobile-signout">Sign out</button></form>}
          </div>
        </nav>
      )}
    </>
  );
}
