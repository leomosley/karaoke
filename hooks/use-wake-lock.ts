"use client";

import { useEffect } from "react";

export function useWakeLock(): void {
  useEffect(() => {
    const acquire = (): void => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      void navigator.wakeLock.request("screen").catch(() => undefined);
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => document.removeEventListener("visibilitychange", acquire);
  }, []);
}
