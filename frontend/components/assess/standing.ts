import type { QueryResponse, Standing } from "@/components/assess/types";

export function standingOf(res: QueryResponse): Standing {
  if (res.standing) return res.standing;
  const signals = res.prediction_signals;
  const vote = signals?.precedent_vote;
  const won = vote?.won ?? 0;
  const lost = vote?.lost ?? 0;
  const cases = vote?.cases ?? [];
  const lean = (p: number | null | undefined) =>
    typeof p === "number" && Math.abs(p - 0.5) >= 0.1 ? (p >= 0.5 ? "favour" : "against") : null;
  const label = signals?.llm_forecast?.label;
  return {
    lean: "unclear",
    party_role: "unknown",
    assumed_role: true,
    legacy: true,
    counts: { favour: won, against: lost, mixed: 0, analogues: won + lost || cases.length },
    cases: cases.map((c) => ({
      case_name: c.case_name,
      citation: c.citation,
      outcome: c.outcome,
      bucket: c.label === 1 ? "allowed" : "dismissed",
      for_user: c.label === 1 ? "favour" : "against",
      relevance: null,
    })),
    abstain_reasons: [
      {
        code: "legacy",
        text: "This assessment was saved by an earlier version that showed a percentage. Run it again to get the current outlook.",
      },
    ],
    signals: {
      past_cases: vote?.n_cases ? (won > lost ? "favour" : won < lost ? "against" : "split") : null,
      trained_model: signals?.classifier?.available ? lean(signals.classifier.win_probability) : null,
      analysis: label === 1 ? "favour" : label === 0 ? "against" : null,
    },
    base_rate: null,
  };
}

function endings(st: Standing) {
  const answering = st.party_role === "respondent";
  const { favour, against, mixed, analogues } = st.counts;
  return {
    allowed: answering ? against : favour,
    dismissed: answering ? favour : against,
    between: mixed,
    total: analogues,
  };
}

export function headline(st: Standing): string {
  if (st.lean === "unclear") {
    return st.counts.analogues < 5 ? "Too few similar judgments for an outlook." : "No clear outlook from these judgments.";
  }
  if (st.lean === "mixed") return "Similar appeals went both ways.";
  const allowed = (st.lean === "favourable") !== (st.party_role === "respondent");
  return allowed ? "Most of the similar appeals were allowed." : "Most of the similar appeals were dismissed.";
}

export function meaning(st: Standing): string | null {
  if (st.lean !== "favourable" && st.lean !== "unfavourable") return null;
  const side = st.party_role === "respondent" ? "If the other side is the one appealing" : "If you are the one appealing";
  return `${side}, that leans ${st.lean === "favourable" ? "your way" : "against you"}.`;
}

export function countsSentence(st: Standing): string {
  const { allowed, dismissed, between, total } = endings(st);
  if (!total) return "No similar Supreme Court judgments were found in the library.";
  if (total === 1) {
    const how = allowed ? "was allowed" : dismissed ? "was dismissed" : "ended in between";
    return `Only one similar Supreme Court judgment was found. The appeal in it ${how}.`;
  }
  return `${total} similar Supreme Court judgments were found. The appeal was allowed in ${allowed}, dismissed in ${dismissed}, and ended in between in ${between}.`;
}

export function baseRateSentence(st: Standing): string | null {
  const base = st.base_rate;
  if (!base || typeof base.filer_won_share !== "number") return null;
  const tenths = Math.round(base.filer_won_share * 10);
  return `Across all ${base.n_cases.toLocaleString("en-IN")} judgments here, about ${tenths} in 10 decided appeals were allowed.`;
}

export function directionWord(direction: string | null | undefined): string {
  if (direction === "favour") return "Leans your way";
  if (direction === "against") return "Leans against you";
  if (direction === "split") return "Split";
  return "No clear direction";
}
