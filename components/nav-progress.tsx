"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Instant feedback for every link tap: a thin lime bar at the top starts the moment an internal
 * link is clicked and completes when the new page is on screen (or after 12 s as a failsafe).
 * "Loading" simply means: a link was tapped while we were on this address, and we still are.
 */
export function NavProgress() {
  const here = `${usePathname()}?${useSearchParams().toString()}`;
  const hereRef = useRef(here);
  useEffect(() => {
    hereRef.current = here;
  }, [here]);
  const [from, setFrom] = useState<string | null>(null);
  const failsafe = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setFrom(hereRef.current);
      if (failsafe.current) clearTimeout(failsafe.current);
      failsafe.current = setTimeout(() => setFrom(null), 12000);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (from === null) return null;
  const loading = from === here;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5" aria-hidden>
      <div
        className={`bg-primary h-full shadow-[0_0_12px_rgb(200_241_53/0.9)] ${loading ? "nav-grow" : "w-full opacity-0 transition-opacity duration-300"}`}
        onTransitionEnd={() => !loading && setFrom(null)}
      />
    </div>
  );
}
