import type { Metadata } from "next";
import Link from "next/link";
import { StandingBooks } from "@/components/explain/StandingBooks";
import { Matched } from "@/components/explain/Matched";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { EXAMPLES } from "@/lib/examples";
import { booksOf } from "@/lib/library";

export const metadata: Metadata = {
  title: "How answers are checked",
  description:
    "Before you see an answer, a second model compares it with the passages it cites. See an answer that passed, one that was held back, and what the check can miss.",
};

const JAYABHAY = "[2022] 1 S.C.R. 148";

export default function HowAnswersAreChecked() {
  const heldBack = EXAMPLES[2];
  return (
    <>
      <Header />
      <main>
        <div className="page-width pb-[clamp(36px,5vw,72px)] pt-[clamp(28px,5vw,72px)]">
          <h1 className="max-w-[11em] text-[clamp(40px,6.4vw,104px)] leading-[0.98]">Answers from judgments are read twice.</h1>
          <p className="mt-6 max-w-[42rem] text-[clamp(18px,1.5vw,22px)]">
            One model writes the assessment or research answer. Before you see it, another model compares it with the passages it cites. If that
            finds a problem, the answer is rewritten once and compared again. What you see is marked in one of three ways.
          </p>
        </div>

        <section className="page-width pb-[clamp(56px,8vw,120px)]">
          <div className="mb-7 grid gap-x-16 gap-y-3 lg:grid-cols-[1fr_1.3fr] lg:items-end">
            <h2 className="text-[clamp(32px,4vw,62px)] leading-[1.03]">Checked</h2>
            <p>
              The second model found the answer supported by the passages. This one is from the question about being
              dismissed after 12 years. Point at a line to see what it was matched with.
            </p>
          </div>
          <Matched />
        </section>

        <section className="bg-field">
          <div className="page-width grid gap-x-[clamp(32px,6vw,110px)] gap-y-6 py-[clamp(56px,8vw,120px)] lg:grid-cols-[1fr_1.3fr]">
            <h2 className="text-[clamp(32px,4vw,62px)] leading-[1.03]">Partly checked</h2>
            <div className="max-w-[42rem] text-[clamp(18px,1.5vw,22px)]">
              <p>
                Something in the answer still couldn’t be matched after the rewrite. You get the answer, and under it a
                list of the statements to look at yourself.
              </p>
              <p className="mt-4">An answer marked this way is never shown with high confidence.</p>
            </div>
          </div>
        </section>

        <section className="on-wall bg-wall text-[#f6ecea]">
          <div className="page-width grid gap-x-[clamp(32px,6vw,110px)] gap-y-10 pt-[clamp(56px,8vw,120px)] lg:grid-cols-[1fr_1.3fr]">
            <div className="lg:pb-[clamp(56px,8vw,120px)]">
              <h2 className="text-[clamp(32px,4vw,62px)] leading-[1.03]">Held back</h2>
              <p className="mt-5 text-[clamp(18px,1.5vw,22px)]">
                If the check fails or can’t run, you don’t get the written answer at all. You get the judgments that were
                found, with their passages word for word, and a button to try again.
              </p>
              <p className="mt-4 text-[#d9c6c3]">
                It happened when we asked: “A tax authority issued a reassessment notice four years after the original
                assessment. Is it valid?” These three came back without an answer.
              </p>
            </div>
            <div className="self-end border-b-[6px] border-[#7b4b37]">
              <StandingBooks books={booksOf(heldBack.matches)} />
            </div>
          </div>
        </section>

        <section className="page-width py-[clamp(56px,8vw,120px)]">
          <h2 className="max-w-[14em] text-[clamp(34px,4.6vw,72px)] leading-[1.02]">What the check can’t do.</h2>
          <div className="mt-10 grid gap-x-[clamp(32px,6vw,110px)] gap-y-12 lg:grid-cols-[1.3fr_1fr]">
            <div className="max-w-[44rem] space-y-8 text-[18px]">
              <div>
                <h3 className="text-[21px] font-semibold">It can miss a mistake.</h3>
                <p className="mt-2">
                  The checker is a language model too. “Checked” means it found nothing wrong, not that nothing is wrong.
                  That is why every judgment opens at the passage the answer used. Read it before you rely on it.
                </p>
              </div>
              <div>
                <h3 className="text-[21px] font-semibold">It doesn’t cover everything.</h3>
                <p className="mt-2">
                  Statute lists, document readings, voice calls and general explanations of the law don’t get the second
                  reading. The workspace says so where it shows them.
                </p>
              </div>
              <div>
                <h3 className="text-[21px] font-semibold">It doesn’t know what isn’t on the shelf.</h3>
                <p className="mt-2">
                  There are 2,000 Supreme Court judgments here, from 2015 to 2024. A later judgment, or one from a High
                  Court, could change the answer.
                </p>
              </div>
              <div>
                <h3 className="text-[21px] font-semibold">The scanned text has errors.</h3>
                <p className="mt-2">
                  The judgments were read by computer from printed reports, so a letter or a section number can be wrong.
                  Check the official report before you quote one.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-[auto_1fr] items-end gap-7 self-start">
              <StandingBooks books={booksOf([JAYABHAY])} />
              <div>
                <h3 className="text-[21px] font-semibold">“Appeal allowed” isn’t always good news.</h3>
                <p className="mt-2">
                  It means whoever appealed won. In this one the employer appealed, and won. If you were the worker, that
                  is a judgment against you.
                </p>
              </div>
            </div>
          </div>
          <Link href="/workspace/assess" className="btn mt-14 px-7 py-3 text-[18px]">
            Start an assessment
          </Link>
        </section>
      </main>
      <Footer />
    </>
  );
}
