import type { Book } from "@/lib/shelf";
import shelf from "@/public/shelf.json";

export const LIBRARY = shelf as unknown as Book[];

const byCitation = new Map(LIBRARY.map((book) => [book[1], book]));

export function booksOf(citations: string[]): Book[] {
  return citations.map((citation) => byCitation.get(citation)).filter((book): book is Book => !!book);
}
