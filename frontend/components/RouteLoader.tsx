"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const SAFETY = 12000;

export function RouteLoader() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);
  const safetyT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    clearTimeout(safetyT.current);
    setActive(false);
  }, [pathname]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      const a = (e.target as HTMLElement | null)?.closest("a");
      if (!a) return;
      const href = a.getAttribute("href");
      const target = a.getAttribute("target");
      if (!href || (target && target !== "_self")) return;
      if (!href.startsWith("/") || href.startsWith("//")) return;
      const dest = href.split("#")[0];
      if (!dest || dest === pathname) return;
      clearTimeout(safetyT.current);
      setActive(true);
      safetyT.current = setTimeout(() => setActive(false), SAFETY);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  useEffect(() => () => clearTimeout(safetyT.current), []);

  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2px] overflow-hidden transition-opacity duration-300 ${
        active ? "opacity-100" : "opacity-0"
      }`}
    >
      <span
        className="absolute top-0 h-full rounded-full bg-gradient-to-r from-transparent via-gold-500 to-gold-500"
        style={{ animation: active ? "route-bar-slide 1.1s ease-in-out infinite" : "none" }}
      />
    </div>
  );
}
