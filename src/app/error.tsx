"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("AREA route error:", error);
  }, [error]);

  return (
    <main className="recovery-page" role="alert">
      <p className="recovery-kicker">AREA / TEMPORARY ERROR</p>
      <p className="recovery-code">!</p>
      <h1>This part of AREA hit a problem.</h1>
      <p className="recovery-copy">Your account and saved information have not been intentionally changed by this screen. Try loading this section again, or return to a working part of AREA.</p>
      {error.digest && <p className="recovery-digest">Reference: {error.digest}</p>}
      <div className="recovery-links">
        <button className="recovery-primary" type="button" onClick={() => reset()}>Try again</button>
        <Link href="/">Return to the street</Link>
        <Link href="/account">Account & notifications</Link>
      </div>
    </main>
  );
}
