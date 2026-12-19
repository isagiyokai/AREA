"use client";

import { useEffect } from "react";
import { setAreaInstallPrompt, type AreaInstallPromptEvent } from "@/lib/area-install-prompt";

export default function AreaInstallManager() {
  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setAreaInstallPrompt(event as AreaInstallPromptEvent);
      window.dispatchEvent(new Event("area:installprompt"));
    };
    const onInstalled = () => {
      setAreaInstallPrompt(null);
      window.dispatchEvent(new Event("area:appinstalled"));
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
