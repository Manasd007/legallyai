"use client";

import { ShimmerText } from "@/components/Progress";

export function BrandLoader({
  label,
  sub,
  size = "md",
}: {
  label?: string;
  sub?: string;
  size?: "sm" | "md";
}) {
  const text = size === "sm" ? "text-lg" : "text-2xl";
  return (
    <div className="flex flex-col items-center justify-center text-center" role="status" aria-live="polite">
      <ShimmerText className={`font-serif ${text} font-normal tracking-[-0.01em]`}>
        {label ?? "Legally AI"}
      </ShimmerText>
      <span className="relative mt-4 block h-px w-28 overflow-hidden rounded-full bg-ink/10" aria-hidden>
        <span
          className="absolute top-0 h-full rounded-full bg-ink/55"
          style={{ animation: "route-bar-slide 1.4s ease-in-out infinite" }}
        />
      </span>
      {sub && <p className="mt-3 text-xs text-ink/45">{sub}</p>}
    </div>
  );
}
