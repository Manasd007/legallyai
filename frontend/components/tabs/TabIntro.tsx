import type { ReactNode } from "react";
import { Horizon } from "@/components/tabs/Horizon";

export type Starter = { label: string; text: string };

export function TabIntro({
  title,
  text,
  composer,
  notice,
  matter,
  onUseMatter,
  examples,
  onExample,
}: {
  title: string;
  text: string;
  composer: ReactNode;
  notice?: ReactNode;
  matter?: string | null;
  onUseMatter?: () => void;
  examples: Starter[];
  onExample: (text: string) => void;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-[980px] px-[max(18px,4vw)] pt-[clamp(20px,7svh,84px)]">
        <h2 className="text-[clamp(42px,5.4vw,88px)] leading-[0.98]">{title}</h2>
        <div className="mt-[clamp(14px,2.6svh,28px)]">{composer}</div>
        {notice}
        {matter && onUseMatter ? (
          <p className="mt-5">
            You have a matter open: <span className="font-print">“{matter.length > 120 ? `${matter.slice(0, 120)}…` : matter}”</span>{" "}
            <button type="button" onClick={onUseMatter} className="text-link">
              Use it here
            </button>
          </p>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 text-soft">
            <h3 className="font-sans">Or try</h3>
            {examples.map((example) => (
              <button
                key={example.label}
                type="button"
                onClick={() => onExample(example.text)}
                className="min-h-[44px] underline decoration-line decoration-2 underline-offset-[6px] transition-colors hover:text-ink hover:decoration-red"
              >
                {example.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <Horizon text={text} />
    </div>
  );
}
