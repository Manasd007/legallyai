import type { Factor } from "@/components/assess/types";

const GROUPS: { key: Factor["assessment"]; title: string }[] = [
  { key: "favorable", title: "What helps you" },
  { key: "unfavorable", title: "What hurts you" },
  { key: "unclear", title: "What depends on facts not given" },
];

export function Factors({ factors }: { factors: Factor[] }) {
  const groups = GROUPS.map((group) => ({
    ...group,
    factors: factors.filter((f) => (GROUPS.some((g) => g.key === f.assessment) ? f.assessment : "unclear") === group.key),
  })).filter((group) => group.factors.length > 0);

  return (
    <div className="factor-columns border-t-2 border-ink">
      {groups.map((group) => (
        <section key={group.key} className="py-5">
          <h3 className="font-show text-[26px] leading-tight">{group.title}</h3>
          <ul className="mt-3 space-y-4">
            {group.factors.map((factor) => (
              <li key={factor.factor}>
                <h4 className="font-semibold">{factor.factor}</h4>
                {factor.reason && <p className="mt-0.5 text-soft">{factor.reason}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
