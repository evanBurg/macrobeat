import { useSyncExternalStore } from "react";

const DISMISS_KEY = "macrobeat:installCardDismissed";

let deferred = null;
let dismissed = readDismissed();
let snapshot = makeSnapshot();
const listeners = new Set();

function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function makeSnapshot() {
  return { canInstall: !!deferred, dismissed };
}

const emit = () => {
  snapshot = makeSnapshot();
  listeners.forEach(listener => listener());
};

export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

// What to tell someone whose browser won't offer the install prompt itself
export const installTip = (userAgent = "", touchPoints = 0) => {
  if (/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && touchPoints > 1)) return "Tap Share, then Add to Home Screen.";
  if (/android/i.test(userAgent)) return "Open the Chrome menu, then tap Add to Home screen.";
  return null;
};

export const promptInstall = async () => {
  const event = deferred;
  if (!event) return;
  // Each event can only prompt once; the browser sends a new one if the person backs out
  deferred = null;
  emit();
  event.prompt();
  await event.userChoice.catch(() => {});
};

export const dismissInstallCard = () => {
  dismissed = true;
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    // Private mode can refuse storage; the card then stays hidden until the page closes
  }
  emit();
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferred = event;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useInstall = () => {
  const { canInstall, dismissed: cardDismissed } = useSyncExternalStore(subscribe, () => snapshot);
  const standalone = isStandalone();
  return {
    standalone,
    canInstall: canInstall && !standalone,
    showCard: canInstall && !standalone && !cardDismissed,
    tip: standalone || canInstall ? null : installTip(window.navigator.userAgent, window.navigator.maxTouchPoints),
    promptInstall,
    dismissCard: dismissInstallCard
  };
};
