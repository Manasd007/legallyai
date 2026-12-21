"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { IconSwap, usePulse } from "@/components/motion";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const { controls, pulse } = usePulse();

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      pulse();
      setTimeout(() => setCopied(false), 1600);
    } catch {
    }
  }

  return (
    <motion.button onClick={copy} animate={controls} whileTap={{ scale: 0.95 }} className="btn-quiet text-xs">
      <IconSwap swapKey={copied ? "done" : "copy"} className="h-3.5 w-3.5">
        {copied ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 text-emerald-600" aria-hidden>
            <path d="M20 6L9 17l-5-5" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a2 2 0 0 1 2-2h10" />
          </svg>
        )}
      </IconSwap>
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </motion.button>
  );
}
