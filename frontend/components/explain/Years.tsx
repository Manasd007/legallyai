import { ShelfKey } from "@/components/shelf/Key";
import { LIBRARY } from "@/lib/library";
import { KIND_WORDS, yearOf } from "@/lib/shelf";

const YEARS = Array.from({ length: 10 }, (_, i) => String(2015 + i)).map((year) => {
  const counts = [0, 0, 0, 0];
  let pages = 0;
  for (const book of LIBRARY) {
    if (yearOf(book[1]) !== year) continue;
    counts[book[3]] += 1;
    pages += book[2];
  }
  return { year, counts, pages, total: counts.reduce((a, b) => a + b, 0) };
});

export function Years() {
  const pages = YEARS.reduce((sum, y) => sum + y.pages, 0);
  return (
    <section className="page-width py-[clamp(56px,8vw,120px)]">
      <div className="grid gap-x-16 gap-y-4 lg:grid-cols-[1.1fr_1fr] lg:items-end">
        <h2 className="text-[clamp(32px,4vw,62px)] leading-[1.03]">What is on the shelf.</h2>
        <p>
          {pages.toLocaleString("en-IN")} printed pages of the Supreme Court Reports. It is a sample of the Court’s work,
          not all of it. High Courts, tribunals and anything after 2024 are not here.
        </p>
      </div>
      <ShelfKey className="mt-8" />
      <ol className="mt-5 grid gap-[3px]">
        {YEARS.map(({ year, counts, total }) => (
          <li key={year} className="grid grid-cols-[3.2rem_1fr] items-center gap-3">
            <span className="font-print text-[19px] font-semibold">{year}</span>
            <span className="flex h-9 border-b-4 border-[#7b4b37] md:h-11">
              {counts.map((n, kind) => (
                <span
                  key={kind}
                  title={`${KIND_WORDS[kind]}: ${n}`}
                  className={`k${kind} year-run`}
                  style={{ width: `${(n / total) * 100}%`, "--n": n } as React.CSSProperties}
                >
                  <span className="sr-only">{KIND_WORDS[kind]}: </span>
                  <span className={n < 7 ? "sr-only" : n < 20 ? "max-md:sr-only" : ""}>{n}</span>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
