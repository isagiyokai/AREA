"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import StatusWindow from "@/components/status-window";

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

export default function SiteNavigation({ signedIn, unreadCount }: { signedIn: boolean; unreadCount: number }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreExpanded, setMoreExpanded] = useState(false);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    setMoreOpen(false);
    setMoreExpanded(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (moreExpanded) setMoreExpanded(false);
        else setMoreOpen(false);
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
      <StatusWindow signedIn={signedIn} />
      <nav className="area-mobile-nav" aria-label="Mobile navigation">
        {primary.slice(0, 4).map(item => (
          <Link key={item.href} href={item.href} aria-current={active(pathname, item.href) ? "page" : undefined} className={active(pathname, item.href) ? "is-active" : undefined}>{item.label}</Link>
        ))}
        <button type="button" aria-expanded={moreOpen} aria-controls="area-mobile-more" className={more.some(item => active(pathname, item.href)) || active(pathname, "/wolves") ? "is-active" : undefined} onClick={() => { setMoreOpen(value => !value); setMoreExpanded(false); }}>More <span aria-hidden="true">{moreOpen ? "−" : "+"}</span></button>
      </nav>
      {moreOpen && moreExpanded && (
        <button
          type="button"
          className="area-mobile-more-backdrop"
          aria-label="Close More menu"
          onClick={() => { setMoreOpen(false); setMoreExpanded(false); }}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        />
      )}
      {moreOpen && (
        <nav
          id="area-mobile-more"
          className={moreExpanded ? "area-mobile-more is-expanded" : "area-mobile-more"}
          aria-label="More AREA sections"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {moreExpanded && <div className="area-mobile-more-head" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
            <span className="mini-label">CHOOSE YOUR NEXT STOP · SWIPE DOWN TO DOCK</span>
            <button type="button" onClick={() => setMoreExpanded(false)} aria-expanded="true">Collapse ↑</button>
          </div>}
          <div className="area-mobile-more-options">
            {mobileOptions.map((item, index) => (
              <Link key={item.href} href={item.href} style={{ animationDelay: `${index * 28}ms` }} className={moreExpanded ? "area-mobile-more-option is-bubble" : "area-mobile-more-option"} onClick={() => { setMoreOpen(false); setMoreExpanded(false); }} aria-current={active(pathname, item.href) ? "page" : undefined}>
                {moreExpanded && <span className="area-mobile-app-mark" aria-hidden="true">{item.mark}</span>}
                <span className="area-mobile-option-label">{item.label}</span>
                {item.href === "/account" && unreadCount > 0 && <span className="area-nav-notice" aria-label={`${unreadCount} unread notifications`}>{unreadCount > 9 ? "9+" : unreadCount}</span>}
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
