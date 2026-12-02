"use client";

import { useEffect } from "react";

/**
 * Downloads the chat code (Nexconn Chat SDK + ChatUI, the biggest part of a project page) in the
 * background once the projects list is idle, so opening a project doesn't wait for it.
 */
export function WarmChat() {
  useEffect(() => {
    const load = () => {
      void import("@nexconn/chat").catch(() => {});
      void import("@nexconn/chatui").catch(() => {});
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(load, { timeout: 3000 });
    else setTimeout(load, 1500);
  }, []);
  return null;
}
