"use client";

import type { ReactNode } from "react";


export type IntroExample = { label: string; onClick: () => void };

export function TabIntro({
  title,
  subtitle,
  composer,
  notice,
  matter,
  onUseMatter,
  examples,
}: {
  title: string;
  subtitle: string;
  composer: ReactNode;
  notice?: ReactNode;
  matter?: string | null;
  onUseMatter?: () => void;
  examples?: IntroExample[];
}) {
  return (
    <div className="mx-auto w-full max-w-2xl px-1 pb-16 pt-[8vh] sm:pt-[13vh]">
      <div className="flex flex-col items-center text-center">
        <h2 className="font-serif text-4xl font-light tracking-[-0.02em] text-ink sm:text-[2.75rem]">
          {title}
        </h2>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink/55">{subtitle}</p>
      </div>

      <div className="mt-9">{composer}</div>

      {notice}

      {matter && onUseMatter && (
        <button
          onClick={onUseMatter}
          className="group mt-3 flex w-full items-center gap-3 rounded-xl bg-gold-400/[0.09] px-4 py-3 text-left text-sm transition-colors hover:bg-gold-400/[0.14]"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-gold-700">
              Continue active matter
            </span>
            <span className="mt-0.5 line-clamp-1 text-ink/70">{matter}</span>
          </span>
        </button>
      )}

      {examples && examples.length > 0 && (
        <div className="mt-8">
          <p className="mb-1 px-3 text-xs text-ink/40">Try an example</p>
          <ul>
            {examples.map((ex) => (
              <li key={ex.label}>
                <button
                  onClick={ex.onClick}
                  className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-ink/60 transition-colors hover:bg-ink/[0.04] hover:text-ink"
                >
                  <span className="min-w-0 flex-1 truncate">{ex.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
