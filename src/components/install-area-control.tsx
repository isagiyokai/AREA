"use client";

import { useEffect, useState } from "react";
import { getAreaInstallPrompt, setAreaInstallPrompt, type AreaInstallPromptEvent } from "@/lib/area-install-prompt";

export default function InstallAreaControl({ compact = false }: { compact?: boolean }) {
  const [promptEvent, setPromptEvent] = useState<AreaInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setInstalled(standalone);
    const syncPrompt = () => setPromptEvent(getAreaInstallPrompt());
    const onInstalled = () => {
      setInstalled(true);
      setAreaInstallPrompt(null);
      setPromptEvent(null);
      setMessage("AREA is installed on this device.");
    };
    syncPrompt();
    window.addEventListener("area:installprompt", syncPrompt);
    window.addEventListener("area:appinstalled", onInstalled);
    return () => {
      window.removeEventListener("area:installprompt", syncPrompt);
      window.removeEventListener("area:appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent) {
      setHelpOpen(value => !value);
      return;
    }
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    setAreaInstallPrompt(null);
    setPromptEvent(null);
    setMessage(choice.outcome === "accepted" ? "AREA is being added to this device." : "No problem. You can install AREA later.");
  }

  const ios = typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  return (
    <section className={compact ? "area-install-control is-compact" : "area-install-control"}>
      <div className="area-install-copy">
        <span className="area-install-mark" aria-hidden="true">↗</span>
        <div><strong>{installed ? "AREA is on your device" : "Make AREA feel at home"}</strong><p>{installed ? "Open it from your Home Screen or app list for a focused, full-screen experience." : "Install AREA for a standalone window, its own icon and a quicker way back to your society."}</p></div>
      </div>
      {!installed && <button type="button" className="area-install-button" onClick={() => void install()}>{promptEvent ? "Install AREA" : "How to install"}</button>}
      {helpOpen && <div className="area-install-help" role="status">
        {ios
          ? "In Safari, tap Share, choose Add to Home Screen, then tap Add. Open AREA from the new Home Screen icon."
          : "Open your browser menu and choose Install app or Add to Home Screen. Some desktop browsers also show an install icon in the address bar."}
      </div>}
      {message && <p className="area-install-message" role="status">{message}</p>}
    </section>
  );
}
