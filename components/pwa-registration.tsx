"use client";

import { useEffect, useState } from "react";

export function PwaRegistration() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let active = true;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, []);

  return failed ? <p className="pwa-notice" role="status">Offline support is unavailable in this browser or connection.</p> : null;
}
