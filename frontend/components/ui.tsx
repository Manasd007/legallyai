import Link from "next/link";
import { Scale, ShieldCheck, FileText, MessageSquare, BookOpen } from "lucide-react";
import { SiteNav, Wordmark } from "@/components/SiteNav";


type IconProps = { className?: string };
const base = "h-6 w-6";

export function ScalesIcon({ className = base }: IconProps) {
 return <Scale className={className} strokeWidth={1.6} aria-hidden />;
}
export function ShieldCheckIcon({ className = base }: IconProps) {
 return <ShieldCheck className={className} strokeWidth={1.6} aria-hidden />;
}
export function DocIcon({ className = base }: IconProps) {
 return <FileText className={className} strokeWidth={1.6} aria-hidden />;
}
export function ChatIcon({ className = base }: IconProps) {
 return <MessageSquare className={className} strokeWidth={1.6} aria-hidden />;
}
export function BookIcon({ className = base }: IconProps) {
 return <BookOpen className={className} strokeWidth={1.6} aria-hidden />;
}


export function Logo({
  withText = true,
  textClassName = "text-[22px]",
}: {
  withText?: boolean;
  textClassName?: string;
}) {
  return (
    <Link href="/" className="inline-flex items-center" aria-label="Legally AI home">
      {withText && <Wordmark className={textClassName} />}
    </Link>
  );
}

export function Nav() {
  return <SiteNav />;
}

const FOOTER_COLS: { title: string; links: [string, string][] }[] = [
  {
    title: "Product",
    links: [
      ["Case Assessment", "/workspace/assess"],
      ["Legal Research", "/workspace/ask"],
      ["Statute Finder", "/workspace/law"],
    ],
  },
  {
    title: "Platform",
    links: [
      ["Methodology", "/#how"],
      ["Verification", "/#trust"],
      ["Sign in", "/login"],
    ],
  },
];

export function Footer() {
  return (
    <footer className="mt-28 border-t border-ink/10">
      <div className="container-page grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-ink/55">
            Legally AI is a legal research platform built on Supreme Court of India judgments.
            It provides legal research, not legal advice.
          </p>
        </div>
        {FOOTER_COLS.map((c) => (
          <div key={c.title}>
            <div className="text-sm font-medium text-ink">{c.title}</div>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="text-ink/70 transition-colors hover:text-ink">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-ink/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-ink/45 sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} Legally AI</span>
          <span>Judgments sourced from public Supreme Court of India records, CC-BY-4.0.</span>
        </div>
      </div>
    </footer>
  );
}
