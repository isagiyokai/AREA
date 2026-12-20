"use client";

import { useEffect } from "react";
import { setAreaInstallPrompt, type AreaInstallPromptEvent } from "@/lib/area-install-prompt";

export default function AreaInstallManager() {
  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setAreaInstallPrompt(event as AreaInstallPromptEvent);
      window.dispatchEvent(new Event("area:installprompt"));
    };
    const onAppInstalled = () => {
      setAreaInstallPrompt(null);
      window.dispatchEvent(new Event("area:appinstalled"));
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  return null;
}
