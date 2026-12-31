import Link from "next/link";
import { Wordmark } from "@/components/site/Header";

const LINKS: [string, string][] = [
  ["Case assessment", "/workspace/assess"],
  ["Legal research", "/workspace/ask"],
  ["Statute finder", "/workspace/law"],
  ["How it works", "/how-it-works"],
  ["How answers are checked", "/how-answers-are-checked"],
  ["Privacy", "/privacy"],
  ["Sign in", "/login"],
];

export function Footer() {
  return (
    <footer className="on-wall bg-wall text-[#f6ecea]">
      <div className="page-width grid gap-10 pb-10 pt-14 lg:grid-cols-[1fr_auto] lg:gap-20">
        <div className="max-w-[36rem]">
          <Wordmark className="text-[32px]" />
          <p className="mt-3 text-[#d9c6c3]">
            Legal research built on Supreme Court of India judgments. It is not legal advice, and it can be wrong. Show
            what you find to an advocate before you act on it.
          </p>
        </div>
        <ul className="grid gap-x-12 sm:grid-cols-2">
          {LINKS.map(([label, href]) => (
            <li key={href}>
              <Link href={href} className="plain-link inline-flex min-h-[44px] items-center">
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="border-t border-white/20 pt-5 text-[15px] text-[#d9c6c3] lg:col-span-2">
          The judgments come from the{" "}
          <a
            href="https://registry.opendata.aws/indian-supreme-court-judgments/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-white"
          >
            Indian Supreme Court Judgments
          </a>{" "}
          open data collection, under CC-BY-4.0.
        </p>
      </div>
    </footer>
  );
}
