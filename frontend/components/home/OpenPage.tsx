import { MarkedPage } from "@/components/shelf/Judgment";
import { EXAMPLES } from "@/lib/examples";
import { caseTitle, type Book } from "@/lib/shelf";

export function OpenPage({ book }: { book: Book }) {
  return (
    <section className="page-width grid gap-x-[clamp(32px,6vw,110px)] gap-y-8 py-[clamp(56px,8vw,120px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]">
      <div className="lg:sticky lg:top-10 lg:self-start">
        <h2 className="text-[clamp(34px,4.2vw,66px)] leading-[1.02]">You see the page, with the lines marked.</h2>
        <p className="mt-5">
          This is a page of {caseTitle(book[0])}, one of the fourteen. The marked lines are the ones that matter for the
          question about the dismissal.
        </p>
        <p className="mt-4">
          Supreme Court Reports print the letters A to H down the side of each page, so lawyers can point to a line. They
          work here too: press one and copy the citation.
        </p>
        <p className="mt-4 text-soft">
          In your workspace, every judgment an answer cites opens in full, at the passage the answer used.
        </p>
      </div>
      <div className="paper bg-panel">
        <MarkedPage plate={EXAMPLES[0].plate} />
      </div>
    </section>
  );
}
