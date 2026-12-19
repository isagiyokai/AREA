"use client";

import { useEffect } from "react";

export default function AreaServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/area-sw.js", { scope: "/" }).catch(() => {
      // AREA remains usable when service workers are unavailable or blocked.
    });
  }, []);
  return null;
}
