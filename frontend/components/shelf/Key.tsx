import { KIND_WORDS } from "@/lib/shelf";

export function ShelfKey({ className = "" }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-1 text-[15px] ${className}`}>
      {KIND_WORDS.map((word, kind) => (
        <li key={word} className="flex items-center gap-2">
          <i aria-hidden className={`k${kind} swatch`} />
          {word}
        </li>
      ))}
    </ul>
  );
}
