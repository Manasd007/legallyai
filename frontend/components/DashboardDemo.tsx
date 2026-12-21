"use client";

import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useMotionValueEvent,
} from "framer-motion";
import { ScalesIcon, ChatIcon, BookIcon, DocIcon } from "@/components/ui";
import { EASE, GlidePill } from "@/components/motion";

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-medium text-ink/45">{children}</p>;
}

function CheckedChip() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
      Verified against sources
    </span>
  );
}

function WindowChrome({ path, children }: { path: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-t-lg border border-b-0 border-ink/10 bg-parchment text-ink shadow-brutal-lg">
      <div className="flex items-center gap-2 border-b border-ink/10 bg-surface px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-ink/10" />
        <span className="h-2.5 w-2.5 rounded-full bg-ink/10" />
        <span className="h-2.5 w-2.5 rounded-full bg-ink/10" />
        <span className="ml-3 text-[11px] text-ink/40">{path}</span>
      </div>
      {children}
    </div>
  );
}

export function StandingPreview() {
  return (
    <WindowChrome path="legally.ai / workspace / assess">
      <div className="grid md:grid-cols-[190px_1fr]">
        <div className="hidden flex-col gap-1 border-r border-ink/10 bg-surface/60 p-3 text-[13px] md:flex">
          {[
            ["Case Assessment", ScalesIcon, true],
            ["Legal Research", ChatIcon, false],
            ["Statute Finder", BookIcon, false],
          ].map(([label, Icon, on]) => {
            const I = Icon as typeof ScalesIcon;
            return (
              <div
                key={label as string}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 ${on ? "bg-ink/[0.06] text-ink" : "text-ink/50"}`}
              >
                <I className="h-4 w-4" />
                {label as string}
              </div>
            );
          })}
        </div>

        <div className="space-y-6 p-6 sm:p-8">
          <div>
            <Label>Facts</Label>
            <p className="mt-1.5 font-serif text-[17px] italic leading-relaxed text-ink/75">
              “My employer terminated me without notice or an inquiry after twelve years of service.”
            </p>
          </div>

          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Label>Outlook</Label>
                <h3 className="mt-2 font-serif text-2xl font-normal leading-snug text-ink sm:text-[1.75rem]">
                  Precedent favours your position.
                </h3>
              </div>
              <span className="rounded-full border border-emerald-600/25 px-3 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                Favourable
              </span>
            </div>
            <p className="mt-2 text-sm text-ink/60">6 of 9 comparable judgments were decided in favour of the employee.</p>
            <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-ink/10">
              <div className="bg-emerald-600/80" style={{ width: "66.6%" }} />
              <div className="bg-gold-400" style={{ width: "11.1%" }} />
              <div className="bg-red-500/70" style={{ width: "22.3%" }} />
            </div>
          </div>

          <div className="grid gap-3 border-t border-ink/10 pt-5 text-sm sm:grid-cols-2">
            <p className="text-ink/65"><span className="font-medium text-emerald-800 dark:text-emerald-300">Strength:</span> no inquiry was held before dismissal</p>
            <p className="text-ink/65"><span className="font-medium text-ink">Fact-dependent:</span> status as a workman</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
            <CheckedChip />
            <span className="text-[11px] text-ink/40">Illustrative example</span>
          </div>
        </div>
      </div>
    </WindowChrome>
  );
}

function AssessScreen() {
  return (
    <div className="space-y-5">
      <div>
        <Label>Facts</Label>
        <p className="mt-1.5 font-serif italic leading-relaxed text-ink/75">
          “My landlord has kept my deposit for four months after I moved out.”
        </p>
      </div>
      <div>
        <Label>Outlook</Label>
        <p className="mt-2 font-serif text-xl text-ink">Precedent is divided.</p>
        <p className="mt-1 text-sm text-ink/60">4 of 7 comparable judgments were decided in favour of the tenant.</p>
        <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-ink/10">
          <div className="bg-emerald-600/80" style={{ width: "57%" }} />
          <div className="bg-red-500/70" style={{ width: "43%" }} />
        </div>
      </div>
      <div className="space-y-2 border-t border-ink/10 pt-4 text-sm">
        <p className="text-ink/65"><span className="font-medium text-emerald-800 dark:text-emerald-300">Strength:</span> the lease specifies a return date</p>
        <p className="text-ink/65"><span className="font-medium text-red-700 dark:text-red-400">Risk:</span> unpaid final utility bills</p>
      </div>
    </div>
  );
}

function AskScreen() {
  return (
    <div className="space-y-4">
      <div className="ml-auto max-w-[80%] rounded-lg bg-ink/[0.06] px-4 py-2.5 text-sm text-ink">
        Can a workman be dismissed without an inquiry?
      </div>
      <div className="max-w-[92%] space-y-3">
        <p className="text-sm leading-relaxed text-ink/80">
          Generally not. Dismissing a workman without a fair inquiry is usually treated as a breach
          of natural justice, and the courts examine closely whether one was held.
        </p>
        <CheckedChip />
        <div className="divide-y divide-ink/[0.07] border-y border-ink/[0.07]">
          {[
            ["Raj Kumar v. Director of Education", "[2016] 1 S.C.R. 697"],
            ["Kailash Singh v. Managing Committee, Mayo College", "[2018] 10 S.C.R. 881"],
          ].map(([name, cite]) => (
            <div key={cite} className="py-2">
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium text-ink">{name}</span>
                <span className="block text-[11px] text-ink/45">{cite}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FindScreen() {
  return (
    <div className="space-y-3">
      <Label>Governing provisions</Label>
      {[
        ["Industrial Disputes Act, 1947", "S. 25F: Conditions before retrenchment", "6 judgments apply this"],
        ["Industrial Disputes Act, 1947", "S. 11A: Tribunal's powers on dismissal", "4 judgments apply this"],
        ["Constitution of India", "Art. 14: Equality before the law", "9 judgments apply this"],
      ].map(([act, sec, cases], i) => (
        <div key={i} className="border-t border-ink/[0.07] pt-3">
          <div className="text-xs font-medium text-ink/55">{act}</div>
          <div className="mt-1 font-serif text-[17px] text-ink">{sec}</div>
          <div className="mt-1.5 text-[11px] text-ink/45">{cases}</div>
        </div>
      ))}
    </div>
  );
}

function DocScreen() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-md border border-ink/[0.07] bg-surface px-3.5 py-2.5">
        <DocIcon className="h-5 w-5 text-ink/50" />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-ink">Termination_Letter.pdf</span>
          <span className="block text-[11px] text-ink/45">4 pages, processed</span>
        </span>
      </div>
      <div>
        <Label>Chronology</Label>
        <div className="mt-2 divide-y divide-ink/[0.07]">
          {[
            ["12 Jan 2012", "Joined as a permanent workman"],
            ["03 Mar 2024", "Terminated with no notice and no inquiry"],
          ].map(([d, e]) => (
            <div key={d} className="flex gap-4 py-2 text-sm">
              <span className="w-24 shrink-0 tabular-nums text-ink/50">{d}</span>
              <span className="text-ink/75">{e}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 border-t border-ink/10 pt-3">
        {["Wrongful termination", "No inquiry", "Workman", "12 years' service"].map((t) => (
          <span key={t} className="rounded-full border border-ink/[0.07] px-2.5 py-0.5 text-[11px] text-ink/60">
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

type Frame = {
  id: string;
  nav: string;
  icon: typeof ScalesIcon;
  title: string;
  body: string;
  render: () => React.JSX.Element;
};

const FRAMES: Frame[] = [
  {
    id: "assess",
    nav: "Case Assessment",
    icon: ScalesIcon,
    title: "Assess the outlook.",
    body: "Benchmark the facts against comparable Supreme Court judgments, with the strengths and risks they turned on.",
    render: AssessScreen,
  },
  {
    id: "ask",
    nav: "Legal Research",
    icon: ChatIcon,
    title: "Research with citations.",
    body: "Every answer cites the judgments it relies on and carries its verification status.",
    render: AskScreen,
  },
  {
    id: "find",
    nav: "Statute Finder",
    icon: BookIcon,
    title: "Identify the governing law.",
    body: "Surface the Acts and sections that apply, each linked to the judgments that interpret them.",
    render: FindScreen,
  },
  {
    id: "docs",
    nav: "Document Review",
    icon: DocIcon,
    title: "Review documents in seconds.",
    body: "Upload a notice, order or contract, including scanned Hindi pages, to extract the chronology, parties and issues.",
    render: DocScreen,
  },
];

function Window({ active }: { active: number }) {
  const reduce = useReducedMotion();
  const Screen = FRAMES[active].render;
  return (
    <div className="overflow-hidden rounded-lg border border-ink/[0.07] bg-parchment shadow-brutal-lg">
      <div className="flex items-center gap-2 border-b border-ink/10 bg-surface px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-ink/10" />
        <span className="h-2.5 w-2.5 rounded-full bg-ink/10" />
        <span className="h-2.5 w-2.5 rounded-full bg-ink/10" />
        <span className="ml-3 text-[11px] text-ink/40">legally.ai / workspace</span>
      </div>
      <div className="min-h-[360px] p-6 sm:p-7">
        <AnimatePresence mode="wait">
          <motion.div
            key={FRAMES[active].id}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            <h3 className="font-serif text-xl font-normal text-ink">{FRAMES[active].title}</h3>
            <div className="mt-5">
              <Screen />
            </div>
            <p className="mt-6 text-[11px] text-ink/40">Illustrative example</p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export function DashboardDemo() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (p) => {
    setActive(Math.min(FRAMES.length - 1, Math.max(0, Math.floor(p * FRAMES.length))));
  });

  const intro = (
    <>
      <h2 className="font-serif text-4xl font-light leading-[1.1] tracking-[-0.02em] text-ink sm:text-5xl">
        A single workspace for the entire matter.
      </h2>
    </>
  );

  return (
    <div id="demo" className="mt-28">
      <section className="container-page py-12 lg:hidden">
        {intro}
        <div className="mt-10 space-y-14">
          {FRAMES.map((f, i) => (
            <div key={f.id} className="space-y-4">
              <div className="font-serif text-xl text-ink">{f.nav}</div>
              <p className="text-sm leading-relaxed text-ink/60">{f.body}</p>
              <Window active={i} />
            </div>
          ))}
        </div>
      </section>

      <section
        ref={ref}
        className="relative hidden lg:block"
        style={{ height: reduce ? "auto" : `${FRAMES.length * 90}vh` }}
      >
        <div className={reduce ? "py-20" : "sticky top-0 flex min-h-screen items-center py-20"}>
          <div className="container-page grid w-full items-center gap-16 lg:grid-cols-[0.85fr_1.15fr]">
            <div>
              {intro}
              <div className="mt-10 space-y-1">
                {FRAMES.map((f, i) => {
                  const on = i === active;
                  return (
                    <div key={f.id} className="relative rounded-lg px-5 py-4">
                      {on && <GlidePill id="tour-rail" className="rounded-lg bg-ink/[0.04]" />}
                      <div className={`relative font-serif text-xl transition-colors duration-300 ${on ? "text-ink" : "text-ink/35"}`}>
                        {f.nav}
                      </div>
                      <AnimatePresence initial={false}>
                        {on && (
                          <motion.p
                            initial={reduce ? false : { opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={reduce ? undefined : { opacity: 0, height: 0 }}
                            transition={{ duration: 0.35, ease: EASE }}
                            className="relative overflow-hidden text-sm leading-relaxed text-ink/60"
                          >
                            <span className="block max-w-md pt-2">{f.body}</span>
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
            <Window active={active} />
          </div>
        </div>
      </section>
    </div>
  );
}
