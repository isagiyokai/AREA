"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const primary = [
  { href: "/", label: "The street" },
  { href: "/explore", label: "Explore" },
  { href: "/society", label: "Society" },
  { href: "/gbas-gbos", label: "Gbas Gbos" },
  { href: "/wolves", label: "Wolves" },
];
const more = [
  { href: "/society/chat", label: "The Commons" },
  { href: "/territories", label: "Territories" },
  { href: "/events", label: "Events" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/wallet", label: "AC wallet" },
  { href: "/market", label: "AREA Market" },
  { href: "/messages", label: "Messages" },
  { href: "/bookmarks", label: "Saved posts" },
  { href: "/account", label: "Account & notifications" },
];

function active(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export default function SiteNavigation({ signedIn, unreadCount }: { signedIn: boolean; unreadCount: number }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [moreOpen]);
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
              <summary aria-label="More sections" aria-haspopup="true" aria-expanded={undefined}>More <span aria-hidden="true">⌄</span></summary>
              <div className="area-more-list">
                {more.map(item => <Link key={item.href} href={item.href} aria-current={active(pathname, item.href) ? "page" : undefined}>{item.label}{item.href === "/account" && unreadCount > 0 && <span className="area-nav-notice" aria-label={`${unreadCount} unread notifications`}>{unreadCount > 9 ? "9+" : unreadCount}</span>}</Link>)}
              </div>
            </details>
          </nav>
          <div className="area-header-actions">
            {signedIn ? (
              <>
                <Link href="/messages" className={active(pathname, "/messages") ? "is-active" : undefined}>Messages</Link>
                <Link href="/account" className={`area-account-nav ${active(pathname, "/account") ? "is-active" : ""}`}>My account{unreadCount > 0 && <span className="area-nav-notice" aria-label={`${unreadCount} unread notifications`}>{unreadCount > 9 ? "9+" : unreadCount}</span>}</Link>
                <form action="/auth/signout" method="post"><button type="submit" className="area-signout">Sign out</button></form>
              </>
            ) : <Link href="/login" className="area-signin">Sign in</Link>}
          </div>
        </div>
      </header>
      <nav className="area-mobile-nav" aria-label="Mobile navigation">
        {primary.slice(0, 4).map(item => (
          <Link key={item.href} href={item.href} aria-current={active(pathname, item.href) ? "page" : undefined} className={active(pathname, item.href) ? "is-active" : undefined}>{item.label}</Link>
        ))}
        <button type="button" aria-expanded={moreOpen} aria-controls="area-mobile-more" className={more.some(item => active(pathname, item.href)) || active(pathname, "/wolves") ? "is-active" : undefined} onClick={() => setMoreOpen(value => !value)}>More <span aria-hidden="true">{moreOpen ? "−" : "+"}</span></button>
      </nav>
      {moreOpen && (
        <nav id="area-mobile-more" className="area-mobile-more" aria-label="More AREA sections">
          {primary.slice(4).map(item => <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)} aria-current={active(pathname, item.href) ? "page" : undefined}>{item.label}</Link>)}
          {more.map(item => <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)} aria-current={active(pathname, item.href) ? "page" : undefined}>{item.label}{item.href === "/account" && unreadCount > 0 && <span className="area-nav-notice" aria-label={`${unreadCount} unread notifications`}>{unreadCount > 9 ? "9+" : unreadCount}</span>}</Link>)}
          {!signedIn && <Link href="/login" onClick={() => setMoreOpen(false)}>Sign in</Link>}
          {signedIn && <form action="/auth/signout" method="post"><button type="submit" className="area-mobile-signout">Sign out</button></form>}
        </nav>
      )}
    </>
  );
}
