import type { Basis } from "@/components/tabs/Turns";
import type { CheckStatus } from "@/components/AnswerCheck";
import type { CaseLike } from "@/components/CitedCase";
import type { Analysis } from "@/components/DocAnalysis";

export type PartyRole = "filer" | "respondent" | "unknown";
type Lean = "favourable" | "mixed" | "unfavourable" | "unclear";
type Side = "favour" | "against" | "mixed";

export type Factor = { factor: string; assessment: "favorable" | "unfavorable" | "unclear"; reason: string };

type StandingCase = {
  case_name: string;
  citation: string;
  year?: number | null;
  outcome: string;
  bucket: string;
  for_user: Side;
  relevance: number | null;
};

export type Standing = {
  lean: Lean;
  party_role: PartyRole;
  assumed_role: boolean;
  legacy?: boolean;
  counts: { favour: number; against: number; mixed: number; analogues: number; pool_cases?: number };
  cases: StandingCase[];
  abstain_reasons: { code: string; text: string }[];
  signals?: {
    past_cases: "favour" | "against" | "split" | null;
    trained_model: "favour" | "against" | null;
    analysis: "favour" | "against" | null;
  };
  base_rate?: { n_cases: number; filer_won_share: number } | null;
};

type Signals = {
  precedent_vote?: {
    applicable: boolean;
    win_probability: number | null;
    n_cases: number;
    won: number;
    lost: number;
    cases?: { case_name: string; citation: string; outcome: string; label: number; similarity: number }[];
  };
  llm_forecast?: { likely_outcome: string; label: number | null };
  classifier?: { available: boolean; win_probability: number | null };
};

export type QueryResponse = {
  category: string;
  follow_up?: boolean;
  situation_summary?: string;
  standing?: Standing;
  prediction_signals?: Signals;
  reasoning?: string;
  key_factors?: Factor[];
  what_would_strengthen?: string[];
  cited_cases?: CaseLike[];
  verification?: { verified_count: number; fabricated_count: number };
  answer?: string;
  message?: string;
  out_of_scope?: boolean;
  web_sources?: { title: string; snippet: string; url: string }[];
  verification_status?: CheckStatus;
  sources_only?: boolean;
  sources?: CaseLike[];
  notice?: string;
  validation?: { flagged?: string[] };
};

export type Item =
  | { id: number; role: "user"; text: string; fileName?: string; control?: boolean; fact?: boolean; facts?: string }
  | { id: number; role: "assistant"; kind: "prediction"; data: QueryResponse }
  | { id: number; role: "assistant"; kind: "doc"; analysis: Analysis; fact?: boolean }
  | {
      id: number;
      role: "assistant";
      kind: "text";
      content: string;
      cases?: CaseLike[];
      weak?: boolean;
      status?: CheckStatus;
      flagged?: string[];
      sourcesOnly?: boolean;
      basis?: Basis;
      retry?: () => void;
    }
  | { id: number; role: "assistant"; kind: "voice"; content: string; citations: string[]; spoken?: string; fact?: boolean }
  | { id: number; role: "assistant"; kind: "error"; content: string; retry?: () => void };
