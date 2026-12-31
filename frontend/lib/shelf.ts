export type Kind = 0 | 1 | 2 | 3;
export type Book = [name: string, citation: string, pages: number, kind: Kind];

export const KIND_WORDS = ["Appeal allowed", "Appeal dismissed", "In between", "Outcome not recorded"] as const;

export function kindOf(outcome?: string): Kind {
  const o = (outcome ?? "").toLowerCase();
  if (!o || /unknown|refer|adjourn|ia disposed/.test(o)) return 3;
  if (/partly|part allowed|remit|remand|modified/.test(o)) return 2;
  if (/dismiss|rejected/.test(o)) return 1;
  if (/allow|set aside/.test(o)) return 0;
  if (/disposed|direction/.test(o)) return 2;
  return 3;
}

export function kindOfBucket(bucket: string): Kind {
  return bucket === "allowed" ? 0 : bucket === "dismissed" ? 1 : 2;
}

const SMALL = new Set(["and", "of", "the", "to", "for", "by", "in", "through", "on", "at", "with"]);
const INITIALS = new Set(["TWAD", "ONGC", "LIC", "NTPC", "CBI", "NCT", "BSNL", "HDFC", "ICICI", "UPSC", "BCCI", "SEBI", "DDA", "ITC", "NHAI", "ESI", "CIT", "II", "III", "IV"]);

function wordCase(word: string, first: boolean): string {
  const letters = word.replace(/[^A-Za-z]/g, "");
  if (letters.length < 2 || word !== word.toUpperCase()) return word;
  if (/^\W*([A-Z]\.)+[A-Z]?\W*$/.test(word) || /^M\/S/.test(word) || INITIALS.has(letters)) return word;
  const lower = word.toLowerCase();
  if (!first && SMALL.has(lower)) return lower;
  return lower.replace(/(^|[^a-z.'’])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
}

export function caseTitle(name: string): string {
  return name
    .replace(/\s+versus\s+/i, " v. ")
    .split(" v. ")
    .map((party) => party.trim().split(/\s+/).map((word, i) => wordCase(word, i === 0)).join(" "))
    .join(" v. ");
}

function shortParty(party: string): string {
  const core = party
    .replace(/^(m\/s\.?|the|shri|smt\.?|dr\.?)\s+/i, "")
    .split(/\s*(?:&|,|\(|\band\b)\s*/i)[0];
  const words = core.split(" ");
  let out = words[0] ?? "";
  for (const word of words.slice(1)) {
    if (`${out} ${word}`.length > 17 && !SMALL.has(out.split(" ").at(-1)!)) break;
    out += ` ${word}`;
  }
  return out;
}

export function spineTitle(name: string): string {
  const [first, second] = caseTitle(name).split(" v. ");
  return second ? `${shortParty(first)}\nv. ${shortParty(second)}` : shortParty(first);
}

export function plainTitle(name: string): string {
  return caseTitle(name)
    .split(" v. ")
    .map((party) => party.replace(/\s*(\(|&|\band (others|another|anr|ors)\b).*$/i, "") || party)
    .join(" v. ");
}

export function yearOf(citation: string): string {
  return citation.match(/\d{4}/)?.[0] ?? "";
}

let request: Promise<Book[]> | null = null;

export function loadShelf(): Promise<Book[]> {
  request ??= fetch("/shelf.json")
    .then((res) => {
      if (!res.ok) throw new Error("The shelf could not be loaded.");
      return res.json() as Promise<Book[]>;
    })
    .catch((error) => {
      request = null;
      throw error;
    });
  return request;
}
