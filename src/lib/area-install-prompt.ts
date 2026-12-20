export type AreaInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

let deferredPrompt: AreaInstallPromptEvent | null = null;

export function setAreaInstallPrompt(event: AreaInstallPromptEvent | null) {
  deferredPrompt = event;
}

export function getAreaInstallPrompt() {
  return deferredPrompt;
}
