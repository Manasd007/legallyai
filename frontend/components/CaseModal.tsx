"use client";

import { ShimmerText } from "@/components/Progress";
import { motion, useDragControls, useReducedMotion, type PanInfo } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { EASE } from "@/components/motion";
import { createPortal } from "react-dom";
import { useScrollLock } from "@/components/scrollLock";

type Chunk = { text: string; role: string; cited: boolean };
type CaseDoc = {
  case_name: string;
  citation: string;
  court: string;
  year: number | null;
  outcome: string;
  n_chunks: number;
  chunks: Chunk[];
};

export type OriginRect = { top: number; left: number; width: number; height: number };

export function CaseModal({
  citation,
  caseName,
  highlightId,
  origin,
  onClose: onClosed,
}: {
  citation?: string;
  caseName?: string;
  highlightId?: string;
  origin?: OriginRect | null;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useDragControls();
  const [closing, setClosing] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [ghost, setGhost] = useState<{ from: OriginRect; to: OriginRect } | null>(null);
  const [ghostDone, setGhostDone] = useState(false);
  const [ghostGone, setGhostGone] = useState(false);

  const onClose = useCallback(() => {
    setClosing(true);
    setTimeout(onClosed, reduce ? 0 : 200);
  }, [onClosed, reduce]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [doc, setDoc] = useState<CaseDoc | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const citedRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const r = await fetch("/api/case", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            citation: citation || "",
            case_name: caseName || "",
            highlight_id: highlightId || "",
          }),
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d?.detail || "Could not load the case.");
        if (active) setDoc(d);
      } catch (e) {
        if (active) setErr(e instanceof Error ? e.message : "Failed to load.");
      }
    })();
    return () => {
      active = false;
    };
  }, [citation, caseName, highlightId]);

  useScrollLock(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (doc) {
      const t = setTimeout(() => citedRef.current?.scrollIntoView({ block: "center" }), 120);
      return () => clearTimeout(t);
    }
  }, [doc]);

  useLayoutEffect(() => {
    if (!mounted) return;
    if (reduce || !origin || !panelRef.current) {
      setGhostDone(true);
      return;
    }
    const r = panelRef.current.getBoundingClientRect();
    setGhost({ from: origin, to: { top: r.top, left: r.left, width: r.width, height: r.height } });
    const t = setTimeout(() => setGhostDone(true), 260);
    return () => clearTimeout(t);
  }, [mounted, reduce, origin]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 700) onClose();
  };

  if (!mounted) return null;

  const contentHidden = !ghostDone;

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 backdrop-blur-[3px] sm:items-center sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: closing ? 0 : 1 }}
      transition={{ duration: 0.22, ease: EASE }}
    >
      {ghost && !ghostGone && (
        <motion.div
          aria-hidden
          className="pointer-events-none fixed z-[101] bg-surface shadow-lift"
          initial={{ ...ghost.from, borderRadius: 10 }}
          animate={{ ...ghost.to, borderRadius: 16 }}
          transition={{ type: "spring", stiffness: 420, damping: 38, mass: 0.8, restDelta: 0.5 }}
          onAnimationComplete={() => setGhostDone(true)}
        />
      )}
      <motion.div
        ref={panelRef}
        className="relative z-[102] flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-surface shadow-lift sm:max-h-[88vh] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
        onAnimationComplete={() => {
          if (ghostDone) setGhostGone(true);
        }}
        initial={false}
        animate={
          closing
            ? { opacity: 0, scale: 0.97, y: 10 }
            : contentHidden
              ? { opacity: 0 }
              : { opacity: 1, scale: 1, y: 0 }
        }
        transition={{ duration: contentHidden ? 0 : 0.2, ease: EASE }}
        drag={mobile && !reduce ? "y" : false}
        dragListener={false}
        dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.06, bottom: 0.55 }}
        onDragEnd={onDragEnd}
      >
        <div
          className="relative flex items-start justify-between gap-3 border-b border-ink/[0.06] bg-surface px-5 py-4 max-sm:touch-none max-sm:pt-6"
          onPointerDown={(e) => {
            if (mobile && !(e.target as HTMLElement).closest("button")) drag.start(e);
          }}
        >
          <span aria-hidden className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-ink/15 sm:hidden" />
          <div className="min-w-0">
            <div className="font-serif text-base font-semibold leading-snug text-ink">
              {doc?.case_name || caseName || "Judgment"}
            </div>
            <div className="mt-1 text-xs text-ink/50">
              {[doc?.citation || citation, doc?.court, doc?.year].filter(Boolean).join(", ")}
              {doc?.outcome ? `. ${doc.outcome}` : ""}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-md p-1.5 text-ink/50 transition hover:bg-ink/5 hover:text-ink"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
              strokeLinecap="round" className="h-5 w-5" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="overflow-auto px-5 py-5 sm:px-6" data-lenis-prevent>
          {err && <p className="text-sm text-red-600 dark:text-red-400">{err}</p>}
          {!doc && !err && (
            <div className="space-y-3 py-6" role="status">
              <span className="flex items-center gap-3 text-sm">
                <ShimmerText className="font-medium">Loading the full judgment…</ShimmerText>
              </span>
              <div className="skeleton h-3 w-11/12" />
              <div className="skeleton h-3 w-4/5" />
              <div className="skeleton h-3 w-5/6" />
            </div>
          )}
          {doc && (
            <div className="mx-auto max-w-2xl">
              <p className="mb-5 rounded-lg bg-ink/[0.035] px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-ink/55">
                Full judgment reconstructed from the indexed corpus ({doc.n_chunks} passage
                {doc.n_chunks === 1 ? "" : "s"}). The{" "}
                <span className="font-semibold text-gold-700">highlighted passage</span> is the one
                the answer relied on.
              </p>

              <div className="space-y-1">
                {doc.chunks.map((ch, i) => (
                  <div
                    key={i}
                    ref={ch.cited ? citedRef : undefined}
                    className={
                      ch.cited
                        ? "scroll-mt-4 my-3 rounded-lg bg-gold-400/15 px-4 py-3.5"
                        : "px-1 py-2"
                    }
                  >
                    {ch.cited ? (
                      <div className="mb-2 text-xs font-medium text-gold-700">
                        Passage the answer relied on
                      </div>
                    ) : (
                      ch.role && (
                        <div className="mb-1.5 text-xs text-ink/35">
                          {ch.role}
                        </div>
                      )
                    )}
                    <p
                      className={`whitespace-pre-wrap font-mono text-[13px] leading-[1.75] ${
                        ch.cited ? "text-ink/90" : "text-ink/70"
                      }`}
                    >
                      {ch.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
