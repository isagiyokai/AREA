"use client";

import "./globals.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="recovery-page recovery-global" role="alert">
          <p className="recovery-kicker">AREA / SYSTEM ERROR</p>
          <p className="recovery-code">!</p>
          <h1>AREA couldn't load this page.</h1>
          <p className="recovery-copy">The page failed before its normal layout could load. Try again, or return to the street.</p>
          <div className="recovery-links">
            <button className="recovery-primary" type="button" onClick={() => reset()}>Try again</button>
            <a href="/">Return to the street</a>
            <a href="/explore">Explore AREA</a>
          </div>
        </main>
      </body>
    </html>
  );
}
