import { directionWord } from "@/components/assess/standing";
import type { QueryResponse, Standing } from "@/components/assess/types";

export function Method({ st, signals }: { st: Standing; signals: NonNullable<QueryResponse["prediction_signals"]> }) {
  const rows = [
    {
      name: "How similar appeals ended",
      says: directionWord(st.signals?.past_cases),
      note: st.counts.analogues ? "Counted from the judgments on the shelf above." : "No similar judgments were found.",
    },
    {
      name: "A model trained on past judgments",
      says: signals.classifier?.available === false ? "Not running" : directionWord(st.signals?.trained_model),
      note: "Its percentages aren’t reliable, so only its direction is used.",
    },
    {
      name: "The written analysis",
      says: directionWord(st.signals?.analysis),
      note: st.signals?.analysis ? "Reasoned from the judgments that were found." : "It came to no firm view on these judgments.",
    },
  ];

  return (
    <details className="method border-y border-line">
      <summary className="flex min-h-[56px] cursor-pointer items-center font-semibold">How this outlook was worked out</summary>
      <div className="pb-7">
        <p className="max-w-[46rem]">
          Three things are looked at separately. If they point different ways, or too few similar judgments were found, you
          get no outlook.
        </p>
        <table className="mt-4 w-full max-w-[60rem] text-left max-md:block">
          <thead className="sr-only">
            <tr>
              <th scope="col">What was looked at</th>
              <th scope="col">What it says</th>
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody className="max-md:block">
            {rows.map((row) => (
              <tr key={row.name} className="border-t border-line align-top max-md:block max-md:py-3">
                <th scope="row" className="font-normal max-md:block md:py-3 md:pr-6">
                  {row.name}
                </th>
                <td className="whitespace-nowrap font-semibold max-md:block md:py-3 md:pr-6">{row.says}</td>
                <td className="text-soft max-md:block md:py-3">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
