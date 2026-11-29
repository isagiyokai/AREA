import Link from "next/link";

export default function NotFound() {
  return (
    <main className="recovery-page">
      <p className="recovery-kicker">AREA / 404</p>
      <p className="recovery-code">404</p>
      <h1>This street doesn't exist.</h1>
      <p className="recovery-copy">The page may have moved, the address may be wrong, or the place may no longer be here. You can get back into AREA from one of these routes.</p>
      <nav className="recovery-links" aria-label="Recovery navigation">
        <Link className="recovery-primary" href="/">Return to the street</Link>
        <Link href="/explore">Explore AREA</Link>
        <Link href="/society">Visit Society</Link>
      </nav>
    </main>
  );
}
