"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const GIVE_UP = 12_000;

export function RouteBar() {
  const pathname = usePathname();
  const [leaving, setLeaving] = useState<string | null>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as HTMLElement | null)?.closest("a");
      const href = link?.getAttribute("href");
      if (!link || !href?.startsWith("/") || href.startsWith("//")) return;
      if (link.target && link.target !== "_self") return;
      if (href.split(/[?#]/)[0] !== pathname) setLeaving(pathname);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), GIVE_UP);
    return () => clearTimeout(timer);
  }, [leaving]);

  if (leaving !== pathname) return null;
  return <div aria-hidden className="route-bar" />;
}
