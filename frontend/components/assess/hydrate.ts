import type { Analysis } from "@/components/DocAnalysis";
import type { Item, PartyRole, QueryResponse } from "@/components/assess/types";
import type { StoredMessage } from "@/components/tabs/types";
import { basisOf } from "@/components/tabs/Turns";

export const VOICE_CALL = "Voice call";

export type Base = { text: string; at: number };
export type Seed = { items: Item[]; docId: string | null; predicted: boolean; role: PartyRole; base: Base | null };

export function hydrate(messages: StoredMessage[], nextId: () => number): Seed {
  const seed: Seed = { items: [], docId: null, predicted: false, role: "unknown", base: null };
  let asked: Extract<Item, { role: "user" }> | null = null;
  for (const message of messages) {
    const id = nextId();
    if (message.role === "user") {
      asked = { id, role: "user", text: message.content };
      seed.items.push(asked);
      continue;
    }
    const payload = message.payload;
    if (typeof payload?.category === "string") {
      const data = payload as QueryResponse;
      seed.items.push({ id, role: "assistant", kind: "prediction", data });
      if (data.category === "legal") {
        seed.predicted = true;
        if (asked) seed.base = { text: asked.text, at: id };
      }
      if (data.standing && !data.standing.assumed_role) seed.role = data.standing.party_role;
    } else if (
      typeof payload?.doc_id === "string" &&
      (payload.summary !== undefined || payload.suggested_questions !== undefined)
    ) {
      seed.items.push({ id, role: "assistant", kind: "doc", analysis: payload as Analysis });
      seed.docId = payload.doc_id;
      if (asked) asked.control = true;
    } else if (payload?.source === "voice") {
      seed.items.push({
        id,
        role: "assistant",
        kind: "voice",
        content: message.content,
        citations: payload.voice_citations || [],
        spoken: payload.spoken,
        fact: !seed.base,
      });
      if (asked) asked.fact = !seed.base && asked.text !== VOICE_CALL;
    } else {
      seed.items.push({
        id,
        role: "assistant",
        kind: "text",
        content: message.content,
        cases: payload?.cited_cases,
        weak: payload?.weak_retrieval,
        status: payload?.verification_status,
        flagged: payload?.validation?.flagged,
        sourcesOnly: payload?.sources_only,
        basis: payload ? basisOf(payload.mode) : "document",
      });
    }
  }
  return seed;
}
