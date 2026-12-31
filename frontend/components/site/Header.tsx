"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";

const PAGES = [
  { label: "How it works", href: "/how-it-works" },
  { label: "How answers are checked", href: "/how-answers-are-checked" },
];

const MENU = [
  { label: "Case assessment", href: "/workspace/assess", cover: "k0" },
  { label: "Legal research", href: "/workspace/ask", cover: "k1" },
  { label: "Statute finder", href: "/workspace/law", cover: "k2" },
  { label: "How it works", href: "/how-it-works", cover: "k3" },
  { label: "How answers are checked", href: "/how-answers-are-checked", cover: "k0" },
  { label: "Sign in", href: "/login", cover: "k1" },
];

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex min-h-[44px] items-center whitespace-nowrap font-show text-[25px] leading-none ${className}`}>
      Legally AI
    </Link>
  );
}

export function Header() {
  const pathname = usePathname();
  return (
    <header className="page-width">
      <nav aria-label="Main" className="flex h-20 items-center gap-x-5">
        <Wordmark className="mr-auto" />
        {PAGES.map((page) => (
          <Link
            key={page.href}
            href={page.href}
            aria-current={pathname === page.href ? "page" : undefined}
            className="plain-link hidden min-h-[44px] items-center whitespace-nowrap aria-[current]:underline aria-[current]:decoration-red aria-[current]:decoration-2 md:inline-flex"
          >
            {page.label}
          </Link>
        ))}
        <Link href="/login" className="plain-link hidden min-h-[44px] items-center whitespace-nowrap sm:inline-flex">
          Sign in
        </Link>
        <div className="-mr-2 flex items-center">
          <ThemeToggle />
          <MenuButton />
        </div>
      </nav>
    </header>
  );
}

function MenuButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    dialog.current?.close();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
        className="btn-icon md:hidden"
      >
        <Menu className="h-6 w-6" strokeWidth={1.75} aria-hidden />
      </button>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-label="Menu" className="menu on-wall">
        <div className="flex h-20 items-center justify-between px-[max(18px,4vw)]">
          <span className="font-show text-[25px]">Legally AI</span>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => dialog.current?.close()}
            className="grid h-11 w-11 place-items-center hover:bg-white/10"
          >
            <X className="h-6 w-6" strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        <ul className="grid gap-[6px] px-[max(18px,4vw)] pb-10">
          {MENU.map((item, i) => (
            <li key={item.href} className="menu-item" style={{ "--i": i } as React.CSSProperties}>
              <Link
                href={item.href}
                onClick={() => dialog.current?.close()}
                className={`volume-flat ${item.cover} flex min-h-[64px] items-center px-6 font-show text-[clamp(21px,6.2vw,28px)] leading-tight`}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
