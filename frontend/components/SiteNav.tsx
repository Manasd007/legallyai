"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useScrollLock } from "@/components/scrollLock";
import { GlidePill } from "@/components/motion";

const LINKS = [
  { label: "Case Assessment", href: "/workspace/assess" },
  { label: "Legal Research", href: "/workspace/ask" },
  { label: "Statute Finder", href: "/workspace/law" },
  { label: "Methodology", href: "/#how" },
];

export function Wordmark({ className = "text-[22px]" }: { className?: string }) {
  return (
    <span className={`whitespace-nowrap font-serif font-normal tracking-[-0.01em] text-ink ${className}`}>
      Legally AI
    </span>
  );
}

export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useScrollLock(open);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        open
          ? "border-b border-ink/10 bg-parchment"
          : scrolled
          ? "border-b border-ink/10 bg-parchment/90 backdrop-blur-md"
          : "border-b border-transparent"
      }`}
    >
      <div className="container-page flex h-16 items-center justify-between gap-6">
        <Link href="/" aria-label="Legally AI home" onClick={() => setOpen(false)}>
          <Wordmark />
        </Link>

        <nav
          onMouseLeave={() => setHover(null)}
          className="hidden items-center gap-1 whitespace-nowrap text-[14px] text-ink/65 lg:flex"
        >
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onMouseEnter={() => setHover(l.href)}
              onFocus={() => setHover(l.href)}
              className="relative rounded-full px-3.5 py-1.5 transition-colors hover:text-ink"
            >
              {hover === l.href && <GlidePill id="nav-hover" className="rounded-full bg-ink/[0.06]" />}
              <span className="relative">{l.label}</span>
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="hidden whitespace-nowrap px-2 text-[14px] text-ink/65 transition-colors hover:text-ink sm:inline">
            Sign in
          </Link>
          <Link href="/workspace/assess" className="btn-primary hidden whitespace-nowrap px-3.5 py-2 sm:inline-flex">
            Get started
          </Link>
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="grid h-9 w-9 place-items-center rounded-md text-ink/70 transition hover:bg-ink/5 hover:text-ink lg:hidden"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
              strokeLinecap="round" className="h-5 w-5" aria-hidden>
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-ink/10 lg:hidden">
          <div className="container-page flex flex-col py-4">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="border-b border-ink/[0.07] py-3.5 font-serif text-xl text-ink"
              >
                {l.label}
              </Link>
            ))}
            <Link href="/workspace/assess" onClick={() => setOpen(false)} className="btn-primary mt-5 w-full">
              Get started
            </Link>
            <Link href="/login" onClick={() => setOpen(false)} className="btn-ghost mt-2 w-full">
              Sign in
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
