"use client";

import { useCallback, useSyncExternalStore } from "react";

const eventName = "jai-hind-demo-change";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(eventName, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(eventName, listener);
  };
}

export function useDemoStore<T>(key: string, fallback: T) {
  const storageKey = `jai-hind:v1:${key}`;
  const serializedFallback = JSON.stringify(fallback);
  const snapshot = useSyncExternalStore(subscribe, () => localStorage.getItem(storageKey) ?? serializedFallback, () => serializedFallback);
  const setValue = useCallback((next: T | ((current: T) => T)) => {
    const current = JSON.parse(localStorage.getItem(storageKey) ?? serializedFallback) as T;
    const value = typeof next === "function" ? (next as (current: T) => T)(current) : next;
    localStorage.setItem(storageKey, JSON.stringify(value));
    window.dispatchEvent(new Event(eventName));
  }, [storageKey, serializedFallback]);

  return [JSON.parse(snapshot) as T, setValue] as const;
}
