"use client";

import { useEffect } from "react";

export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const scriptUrl = new URL("sw.js", window.location.href);
      const scopeUrl = new URL("./", window.location.href);
      navigator.serviceWorker.register(scriptUrl, { scope: scopeUrl.pathname }).catch((error) => {
        console.error("Service worker registration failed", error);
      });
    }
  }, []);

  return null;
}
