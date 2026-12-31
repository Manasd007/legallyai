"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { plainly } from "@/lib/errors";

type Mode = "closed" | "options" | "rename" | "delete";

export function MatterRow({
  title,
  about,
  open,
  href,
  onNavigate,
  onRename,
  onDelete,
}: {
  title: string;
  about: string;
  open: boolean;
  href?: string;
  onNavigate?: () => void;
  onRename: (title: string) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [mode, setMode] = useState<Mode>("closed");
  const [name, setName] = useState(title);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (mode !== "closed") panel.current?.querySelector<HTMLElement>("[data-first]")?.focus();
  }, [mode]);

  function show(next: Mode) {
    setProblem(null);
    setName(title);
    setMode(next);
    if (next === "closed") toggle.current?.focus();
  }

  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      return true;
    } catch (error) {
      setProblem(plainly(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function rename(e: FormEvent) {
    e.preventDefault();
    if (busy || !name.trim()) return;
    if (name.trim() === title || (await attempt(() => onRename(name)))) show("closed");
  }

  function closeOnEscape(e: KeyboardEvent) {
    if (e.key !== "Escape" || mode === "closed") return;
    e.preventDefault();
    e.stopPropagation();
    if (!busy) show("closed");
  }

  const label = (
    <>
      <span className="line-clamp-2 break-words font-print text-[17px] leading-[1.25]">{title}</span>
      <span className="mt-1 block truncate text-[14px] text-soft">{about}</span>
    </>
  );

  if (!href) {
    return (
      <li aria-current={open ? "true" : undefined} className="matter">
        {label}
      </li>
    );
  }

  return (
    <li className="matter-row" data-current={open || undefined} onKeyDown={closeOnEscape}>
      <div className="flex items-start">
        <Link href={href} onClick={onNavigate} aria-current={open ? "true" : undefined} className="matter min-w-0 flex-1">
          {label}
        </Link>
        <button
          ref={toggle}
          type="button"
          onClick={() => show(mode === "closed" ? "options" : "closed")}
          aria-expanded={mode !== "closed"}
          aria-controls={id}
          aria-label={`Rename or delete ${title}`}
          title="Rename or delete"
          className="btn-icon mt-1"
        >
          <MoreHorizontal className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <div ref={panel} id={id} hidden={mode === "closed"} className="px-3 pb-3 text-[15px]">
        {mode === "options" && (
          <div className="flex gap-6">
            <button type="button" data-first onClick={() => show("rename")} className="text-link min-h-[44px]">
              Rename
            </button>
            <button type="button" onClick={() => show("delete")} className="text-link min-h-[44px]">
              Delete
            </button>
          </div>
        )}
        {mode === "rename" && (
          <form onSubmit={rename} className="grid gap-2">
            <label htmlFor={`${id}-name`} className="font-semibold">
              New name
            </label>
            <input
              id={`${id}-name`}
              data-first
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
              className="h-11 w-full min-w-0 bg-panel px-3 text-[16px] text-ink shadow-[inset_0_0_0_1px_rgb(var(--ink))]"
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy || !name.trim()} className="btn px-4">
                {busy ? "Saving…" : "Save"}
              </button>
              <button type="button" disabled={busy} onClick={() => show("closed")} className="btn-plain">
                Cancel
              </button>
            </div>
          </form>
        )}
        {mode === "delete" && (
          <div className="grid gap-2">
            <p className="leading-snug">
              Delete this matter? Everything saved in it goes too, including any document’s text. This can’t be undone.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void attempt(onDelete)} className="btn px-4">
                {busy ? "Deleting…" : "Delete"}
              </button>
              <button type="button" data-first disabled={busy} onClick={() => show("closed")} className="btn-plain">
                Keep it
              </button>
            </div>
          </div>
        )}
        {problem && (
          <p role="alert" className="mt-2 font-semibold leading-snug text-alert">
            {problem}
          </p>
        )}
      </div>
    </li>
  );
}
