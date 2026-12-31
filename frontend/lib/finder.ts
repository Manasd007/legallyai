import type { Book, Kind } from "./shelf";

export const FIRST_YEAR = 2015;
export const LAST_YEAR = 2024;

const JOINERS = new Set(["v", "vs", "versus"]);

function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function termsOf(words: string): string[] {
  const all = fold(words).split(" ").filter(Boolean);
  const named = all.filter((term) => !JOINERS.has(term));
  return named.length ? named : all;
}

export function foldBooks(books: Book[]): string[] {
  return books.map((book) => fold(`${book[0]} ${book[1]}`));
}

export function findBooks(books: Book[], folded: string[], terms: string[], kind: Kind | null): Book[] {
  if (!terms.length && kind === null) return [];
  return books.filter(
    (book, i) => (kind === null || book[3] === kind) && terms.every((term) => folded[i].includes(term)),
  );
}

export function yearNotHeld(terms: string[]): string | null {
  const years = terms.filter((term) => /^(1[89]|20)\d\d$/.test(term));
  const held = years.some((year) => Number(year) >= FIRST_YEAR && Number(year) <= LAST_YEAR);
  return held ? null : (years[0] ?? null);
}
