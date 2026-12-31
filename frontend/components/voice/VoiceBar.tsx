"use client";

import type { Phase } from "@/components/voice/useVoiceSession";

const BOOKS = Array.from({ length: 34 }, (_, i) => {
  const fromMiddle = Math.abs(i - 16.5) / 16.5;
  return {
    cover: ["k0", "k1", "k0", "k2", "k0", "k3", "k1"][i % 7],
    width: 5 + ((i * 7) % 6),
    rest: 0.24 + ((i * 13) % 9) / 60,
    reach: Math.cos((fromMiddle * Math.PI) / 2) * (0.75 + ((i * 17) % 11) / 40),
  };
});

export function VoiceBar({
  phase,
  status,
  level,
  agentSpeaking,
  onStop,
  onCancel,
}: {
  phase: Phase;
  status: string;
  level: number;
  agentSpeaking: boolean;
  onStop: () => void;
  onCancel: () => void;
}) {
  const live = phase === "live";
  const loudness = live ? (agentSpeaking ? 0.12 : level) : 0;

  return (
    <div className="on-wall flex flex-wrap items-center gap-x-6 gap-y-3 bg-wall px-[clamp(16px,2.4vw,32px)] pb-4 pt-3 text-[#f6ecea]">
      <div aria-hidden className="flex h-[72px] min-w-[200px] flex-1 items-end justify-center gap-[2px] overflow-hidden border-b-[6px] border-[#7b4b37]">
        {BOOKS.map((book, i) => (
          <i
            key={i}
            className={`${book.cover} voice-book`}
            style={{ width: book.width, transform: `scaleY(${Math.min(1, book.rest + loudness * book.reach)})` }}
          />
        ))}
      </div>
      <p aria-live="polite" className="min-w-[8.5rem] font-semibold">
        {live && agentSpeaking ? "Speaking…" : status}
      </p>
      {live ? (
        <button type="button" onClick={onStop} className="btn hover:!bg-white hover:!text-[#1d0f11]">
          Finish and write it up
        </button>
      ) : (
        <button
          type="button"
          onClick={onCancel}
          disabled={phase === "summarizing"}
          className="min-h-[44px] px-5 font-semibold shadow-[inset_0_0_0_1px_#fff] hover:bg-white hover:text-[#1d0f11] disabled:opacity-50"
        >
          Cancel
        </button>
      )}
    </div>
  );
}
