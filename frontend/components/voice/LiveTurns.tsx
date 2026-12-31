"use client";

import { turnText, type Turn } from "@/components/voice/useVoiceSession";

export function LiveTurns({ turns }: { turns: Turn[] }) {
  const spoken = turns.filter((turn) => turnText(turn).length > 0);
  if (!spoken.length) return null;

  return (
    <ol className="space-y-5">
      {spoken.map((turn) => (
        <li key={`${turn.role}-${turn.turn}`} data-turn className="spoken max-w-[46rem] scroll-mt-24">
          <span className="block text-[15px] font-semibold text-soft">{turn.role === "user" ? "You" : "Legally AI"}</span>
          <span className={turn.role === "user" ? "font-print text-[20px]" : "text-[18px]"}>
            {turn.final}
            {turn.partial && <span className="text-soft"> {turn.partial}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
