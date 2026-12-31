"use client";

import { Moon, Sun } from "lucide-react";
import { flushSync } from "react-dom";
import { useSyncExternalStore } from "react";
import { useStill } from "@/lib/motion";

function watchTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const still = useStill();
  const dark = useSyncExternalStore(
    watchTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );

  function toggle() {
    const root = document.documentElement;
    const next = !dark;
    const apply = () => {
      root.classList.toggle("dark", next);
      try {
        localStorage.setItem("theme", next ? "dark" : "light");
      } catch {}
    };
    if (still || !document.startViewTransition) {
      apply();
      return;
    }
    const transition = document.startViewTransition(() => flushSync(apply));
    transition.ready
      .then(() => {
        root.animate(
          { clipPath: ["inset(0 0 100% 0)", "inset(0 0 0 0)"] },
          { duration: 480, easing: "cubic-bezier(.6,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
        );
      })
      .catch(() => undefined);
  }

  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={`btn-icon ${className}`}
    >
      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
    </button>
  );
}
