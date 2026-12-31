import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

function watch(query: string) {
  return (notify: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", notify);
    return () => media.removeEventListener("change", notify);
  };
}

const STILL = "(prefers-reduced-motion: reduce)";
const watchStill = watch(STILL);

export function useStill(): boolean {
  return useSyncExternalStore(
    watchStill,
    () => window.matchMedia(STILL).matches,
    () => false,
  );
}

export function useSeen(ref: RefObject<HTMLElement | null>, share = 0.35): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || seen) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold: share },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, seen, share]);
  return seen;
}

export function useFollow<T extends HTMLElement>(step: number): RefObject<T | null> {
  const thread = useRef<T>(null);
  const last = useRef(step);
  const still = useStill();
  useEffect(() => {
    if (last.current === step) return;
    last.current = step;
    const turns = thread.current?.querySelectorAll("[data-turn]");
    turns?.[turns.length - 1]?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  }, [step, still]);
  return thread;
}
