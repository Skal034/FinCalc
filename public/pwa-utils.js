import { useState, useEffect } from "react";

// Captures the beforeinstallprompt event so the app can show a custom
// "Add to Home Screen" button instead of relying on the browser's mini-infobar.
export function usePWAInstall() {
  const [prompt, setPrompt] = useState(null);

  useEffect(() => {
    const onPrompt = e => { e.preventDefault(); setPrompt(e); };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") setPrompt(null);
  };

  return { canInstall: !!prompt, install };
}

// Tracks navigator.onLine, updating live on network changes.
export function useOnlineStatus() {
  const [online, setOnline] = useState(
    () => typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const on  = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online",  on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online",  on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return online;
}

// Detects when a new service worker version is waiting to activate.
// Returns { hasUpdate, applyUpdate }.
// The app sends SKIP_WAITING to the SW; controllerchange then reloads the page.
export function useSWUpdate() {
  const [waitingSW, setWaitingSW] = useState(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!refreshing) { refreshing = true; window.location.reload(); }
    });

    navigator.serviceWorker.ready.then(reg => {
      if (reg.waiting) { setWaitingSW(reg.waiting); return; }
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) {
            setWaitingSW(sw);
          }
        });
      });
    });
  }, []);

  const applyUpdate = () => {
    if (!waitingSW) return;
    waitingSW.postMessage({ type: "SKIP_WAITING" });
    setWaitingSW(null);
  };

  return { hasUpdate: !!waitingSW, applyUpdate };
}
