"use client";

import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useCallback, type ReactNode } from "react";

export const EASE = [0.22, 1, 0.36, 1] as const;

export function FadeUp({
  children,
  className,
  delay = 0,
  y = 14,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      animate={reduce ? undefined : { opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

export const GLIDE = { type: "spring", stiffness: 520, damping: 40, mass: 0.7 } as const;

export function GlidePill({ id, className = "" }: { id: string; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden
      layoutId={reduce ? undefined : id}
      transition={GLIDE}
      className={`pointer-events-none absolute inset-0 ${className}`}
    />
  );
}

export function IconSwap({
  swapKey,
  children,
  className = "",
}: {
  swapKey: string;
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const hidden = reduce ? { opacity: 0 } : { opacity: 0, scale: 0.55, filter: "blur(4px)" };
  return (
    <span className={`relative inline-grid place-items-center ${className}`}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={swapKey}
          className="grid place-items-center"
          initial={hidden}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          exit={hidden}
          transition={{ duration: 0.24, ease: EASE }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function usePulse() {
  const controls = useAnimationControls();
  const reduce = useReducedMotion();
  const pulse = useCallback(() => {
    if (reduce) return;
    void controls.start({ scale: [1, 0.9, 1.07, 1], transition: { duration: 0.4, ease: EASE } });
  }, [controls, reduce]);
  return { controls, pulse };
}

export function MaskReveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { clipPath: "inset(0% 0% 100% 0%)", opacity: 0.35, y: 10 }}
      animate={{
        clipPath: "inset(0% 0% 0% 0%)",
        opacity: 1,
        y: 0,
        transitionEnd: { clipPath: "none" },
      }}
      transition={{ duration: reduce ? 0.2 : 0.75, ease: EASE, delay: reduce ? 0 : delay }}
    >
      {children}
    </motion.div>
  );
}
