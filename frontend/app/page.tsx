import Link from "next/link";
import { Nav, Footer } from "@/components/ui";
import { DashboardDemo, StandingPreview } from "@/components/DashboardDemo";

const MODULES: { title: string; body: string; href: string }[] = [
  {
    title: "Case Assessment",
    body:
      "Benchmark the facts of a matter against comparable Supreme Court judgments. Get the outlook, the key factors and recommended next steps.",
    href: "/workspace/assess",
  },
  {
    title: "Legal Research",
    body:
      "Ask any question of Indian law and receive a cited answer, with every authority one click from the full judgment.",
    href: "/workspace/ask",
  },
  {
    title: "Statute Finder",
    body:
      "Identify the Acts and sections that govern a set of facts, alongside the judgments that interpret them.",
    href: "/workspace/law",
  },
];

const STEPS: [string, string][] = [
  ["Intake", "Describe the facts, or upload a notice, order or contract. Scanned and Hindi documents are supported."],
  ["Retrieval", "Hybrid search and a reranking model surface the most relevant judgments and passages."],
  ["Analysis", "The outlook, key factors and next steps are drawn from how comparable matters were decided."],
  ["Verification", "A second model checks every conclusion against the cited passages before it is shown."],
];

const CHECKS: { label: string; tone: string; body: string }[] = [
  {
    label: "Verified",
    tone: "text-emerald-700 dark:text-emerald-400",
    body: "An independent review compared the answer with its cited passages and found it supported.",
  },
  {
    label: "Partially verified",
    tone: "text-amber-700 dark:text-amber-400",
    body: "Most of the answer is supported. Any statement that could not be matched is flagged for review.",
  },
  {
    label: "Sources only",
    tone: "text-ink",
    body: "If verification cannot run, the analysis is withheld and only the source judgments are shown.",
  },
];

const PRACTICE_AREAS = [
  "Employment and service",
  "Tenancy and property",
  "Cheque dishonour, S.138",
  "Consumer protection",
  "Family and maintenance",
  "Bail and quashing",
  "Motor accident claims",
  "Contracts and specific performance",
  "Taxation",
  "Defamation",
];

export default function Home() {
  return (
    <>
      <Nav />

      <section className="container-page pt-36 sm:pt-44">
        <div className="max-w-4xl">
          <h1 className="rise font-serif text-[2.9rem] font-light leading-[1.04] tracking-[-0.025em] text-ink sm:text-[4.2rem] lg:text-[5rem]">
            Legal intelligence, grounded in precedent.
          </h1>
          <p
            className="rise mt-7 max-w-2xl text-lg leading-relaxed text-ink/60"
            style={{ animationDelay: "80ms" }}
          >
            Legally AI assesses matters, answers questions of law and identifies governing statutes,
            with every conclusion traced to the Supreme Court of India judgments behind it.
          </p>
          <div className="rise mt-9 flex flex-wrap items-center gap-3" style={{ animationDelay: "160ms" }}>
            <Link href="/workspace/assess" className="btn-primary px-5 py-3">
              Get started
            </Link>
            <a href="#how" className="btn-ghost px-5 py-3">
              See how it works
            </a>
          </div>
        </div>

        <div className="rise mt-20" style={{ animationDelay: "240ms" }}>
          <div className="band overflow-hidden rounded-xl px-4 pt-10 sm:px-10 sm:pt-14 lg:px-16 lg:pt-16">
            <div className="mx-auto max-w-4xl translate-y-px">
              <StandingPreview />
            </div>
          </div>
        </div>
      </section>

      <section className="container-page mt-24">
        <p className="max-w-3xl border-t border-ink/10 pt-8 font-serif text-2xl font-light leading-snug text-ink/80 sm:text-[1.7rem]">
          Built on 2,000 Supreme Court of India judgments from 2015 to 2024, divided into 88,988
          passages that are searched by meaning and by keyword for every query.
        </p>
      </section>

      <section id="tools" className="container-page mt-32">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr] lg:items-end">
          <h2 className="font-serif text-4xl font-light leading-[1.1] tracking-[-0.02em] text-ink sm:text-5xl">
            One platform for every stage of a matter.
          </h2>
          <p className="max-w-xl text-ink/60 lg:justify-self-end">
            Enter the facts once. Your matter carries across assessment, research and statutes,
            so every answer builds on the same context.
          </p>
        </div>

        <ul className="mt-14 border-t border-ink/10">
          {MODULES.map((t) => (
            <li key={t.title} className="border-b border-ink/10">
              <Link
                href={t.href}
                className="group grid gap-2 py-7 md:grid-cols-[1fr_1.6fr] md:gap-10"
              >
                <h3 className="font-serif text-2xl font-normal text-ink underline-offset-[6px] decoration-ink/30 group-hover:underline">
                  {t.title}
                </h3>
                <p className="max-w-xl text-[15px] leading-relaxed text-ink/60">{t.body}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <DashboardDemo />

      <section id="how" className="container-page scroll-mt-20">
        <div className="band overflow-hidden rounded-xl px-7 py-16 text-cream sm:px-12 lg:px-16 lg:py-20">
          <h2 className="max-w-2xl font-serif text-4xl font-light leading-[1.1] tracking-[-0.02em] sm:text-5xl">
            How a set of facts becomes a verified answer.
          </h2>
          <dl className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {STEPS.map(([t, d]) => (
              <div key={t} className="border-t border-cream/15 pt-6">
                <dt className="font-serif text-2xl font-normal">{t}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-cream/60">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="trust" className="container-page mt-32 scroll-mt-20">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="font-serif text-4xl font-light leading-[1.1] tracking-[-0.02em] text-ink sm:text-5xl">
              Every answer is checked against its sources.
            </h2>
            <p className="mt-6 max-w-lg leading-relaxed text-ink/60">
              Before an answer reaches you, an independent review checks it against the judgments
              it cites. The result is shown alongside every answer, and nothing unverified is
              presented as analysis.
            </p>
          </div>
          <dl className="divide-y divide-ink/10 border-y border-ink/10">
            {CHECKS.map((c) => (
              <div key={c.label} className="py-6">
                <dt className={`font-medium ${c.tone}`}>{c.label}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-ink/60">{c.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="container-page mt-32">
        <h2 className="font-serif text-2xl font-normal text-ink">Practice areas covered</h2>
        <ul className="mt-8 grid grid-cols-1 border-t border-ink/10 sm:grid-cols-2 lg:grid-cols-5">
          {PRACTICE_AREAS.map((m) => (
            <li key={m} className="border-b border-ink/10 py-4 pr-4 font-serif text-lg text-ink/85">
              {m}
            </li>
          ))}
        </ul>
      </section>

      <section className="container-page mt-32">
        <div className="band overflow-hidden rounded-xl px-8 py-20 text-center text-cream sm:px-16">
          <h2 className="mx-auto max-w-2xl font-serif text-4xl font-light leading-[1.1] tracking-[-0.02em] sm:text-5xl">
            Bring your next matter to Legally AI.
          </h2>
          <p className="mx-auto mt-5 max-w-md text-cream/60">
            Describe the facts or upload a notice, order or contract to begin an assessment.
          </p>
          <Link
            href="/workspace/assess"
            className="mt-9 inline-flex items-center rounded-md bg-cream px-5 py-3 text-sm font-medium text-navy-950 transition-colors hover:bg-cream/85"
          >
            Get started
          </Link>
          <p className="mx-auto mt-8 max-w-md text-xs text-cream/40">
            Legally AI provides legal research, not legal advice. Consult an advocate before acting.
          </p>
        </div>
      </section>

      <Footer />
    </>
  );
}
