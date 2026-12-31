"use client";

import { useOpenJudgment } from "@/components/shelf/Judgment";
import { Volume } from "@/components/shelf/Volume";
import type { Book } from "@/lib/shelf";

export function StandingBooks({ books }: { books: Book[] }) {
  const openJudgment = useOpenJudgment();
  return (
    <div className="flex items-end gap-[5px]">
      {books.map((book, i) => (
        <Volume
          key={book[1]}
          name={book[0]}
          citation={book[1]}
          kind={book[3]}
          onClick={() => openJudgment({ name: book[0], citation: book[1], pages: book[2], kind: book[3] })}
          className="h-[200px] w-[62px]"
          textClass="text-[16px]"
          style={{ "--i": i } as React.CSSProperties}
        />
      ))}
    </div>
  );
}
