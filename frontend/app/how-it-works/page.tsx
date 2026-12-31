import type { Metadata } from "next";
import Link from "next/link";
import { Narrowing } from "@/components/explain/Narrowing";
import { OutlookTry } from "@/components/explain/OutlookTry";
import { Years } from "@/components/explain/Years";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { TRACE } from "@/lib/examples";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "Follow one real question from 2,000 Supreme Court of India judgments down to the 14 that were counted, and try the rule that decides when an outlook is given.",
};

export default function HowItWorks() {
  return (
    <>
      <Header />
      <main>
        <div className="page-width grid gap-x-16 gap-y-6 pb-[clamp(40px,6vw,84px)] pt-[clamp(28px,5vw,72px)] lg:grid-cols-[1.3fr_1fr] lg:items-end">
          <h1 className="text-[clamp(40px,6.4vw,104px)] leading-[0.98]">How it gets from your words to the right cases.</h1>
          <div>
            <p>This is one real question, followed all the way through. The numbers are from the search itself.</p>
            <blockquote className="mt-4 font-print text-[clamp(20px,1.7vw,26px)] leading-snug">“{TRACE.question}”</blockquote>
          </div>
        </div>
        <Narrowing />
        <div className="page-width py-[clamp(40px,6vw,88px)]">
          <p className="max-w-[44rem] text-[clamp(20px,1.9vw,28px)] leading-snug">
            Before you see the answer, another model compares it with the passages it cites.{" "}
            <Link href="/how-answers-are-checked" className="text-link">
              See how answers are checked
            </Link>
          </p>
        </div>
        <div className="border-y border-line">
          <OutlookTry />
        </div>
        <section className="page-width grid gap-x-[clamp(32px,6vw,110px)] gap-y-8 py-[clamp(56px,8vw,120px)] lg:grid-cols-[1fr_1.35fr]">
          <h2 className="text-[clamp(32px,4vw,62px)] leading-[1.03]">If you give it a document instead.</h2>
          <div className="max-w-[42rem]">
            <p>
              A PDF or Word file with real text in it is read directly. A photo or a scan is read by a text recognition
              model that knows English and Hindi. If that is too unsure of a page, a second model reads it.
            </p>
            <p className="mt-4">
              You are told when a line was hard to read, and you can see which ones, so you know what to check against the
              paper in your hand. An amount or a date that was misread can change everything.
            </p>
            <p className="mt-4 text-soft">
              A file can be up to 10 MB. For a scan it reads the first 8 pages, and names any
              page it did not read. In a very long document it works from the
              first 30,000 characters, and says so.
            </p>
          </div>
        </section>
        <div className="border-t border-line">
          <Years />
        </div>
      </main>
      <Footer />
    </>
  );
}
