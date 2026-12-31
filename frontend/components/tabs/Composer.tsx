"use client";

import { Mic } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useVoiceEnabled } from "@/components/voice/useVoiceSession";

const AFTER_CLICK_MS = 120;

export function Composer({
  value,
  onChange,
  onSend,
  label,
  placeholder,
  sendLabel,
  canSend,
  onVoice,
  tools,
  above,
  attached,
  small = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  label: string;
  placeholder: string;
  sendLabel: string;
  canSend: boolean;
  onVoice?: () => void;
  tools?: ReactNode;
  above?: ReactNode;
  attached?: ReactNode;
  small?: boolean;
}) {
  const voiceEnabled = useVoiceEnabled();
  const area = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const folded = small && !open && !value && !attached;

  useEffect(() => {
    if (!open) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const outside = (node: EventTarget | null) => !root.current?.contains(node as Node | null);
    const pressed = (e: PointerEvent) => {
      if (outside(e.target)) timer = setTimeout(() => setOpen(false), AFTER_CLICK_MS);
    };
    const tabbed = (e: KeyboardEvent) => {
      if (e.key === "Tab" && outside(document.activeElement)) setOpen(false);
    };
    document.addEventListener("pointerup", pressed);
    document.addEventListener("keyup", tabbed);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerup", pressed);
      document.removeEventListener("keyup", tabbed);
    };
  }, [open]);

  function submit() {
    if (!canSend) return;
    setOpen(false);
    onSend();
  }

  useEffect(() => {
    const node = area.current;
    if (!node) return;
    const fit = () => {
      node.style.height = "0px";
      node.style.height = node.scrollHeight ? `${Math.min(node.scrollHeight, small ? 220 : Infinity, window.innerHeight * 0.36)}px` : "";
    };
    fit();
    const resized = new ResizeObserver(fit);
    resized.observe(node.form!);
    return () => resized.disconnect();
  }, [value, small]);

  return (
    <div ref={root} data-folded={folded}>
      {above && <div className="composer-above">{above}</div>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className={small ? "composer" : "page-writer"}
      >
        {attached}
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <textarea
          ref={area}
          id={id}
          value={value}
          rows={small ? 1 : 2}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setOpen(true);
            onChange(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            submit();
          }}
          data-long={value.length > 170}
          className="block w-full resize-none bg-transparent text-ink outline-none placeholder:text-soft"
        />
        <div className={`composer-row flex flex-wrap items-center gap-1 ${small ? "pl-1.5" : "pt-3"}`}>
          {tools && <span className="composer-tools">{tools}</span>}
          <span className="ml-auto flex items-center gap-1">
            {onVoice && voiceEnabled && (
              <button type="button" onClick={onVoice} aria-label="Speak instead" title="Speak instead" className="btn-icon">
                <Mic className="h-5 w-5" strokeWidth={1.8} aria-hidden />
              </button>
            )}
            <button type="submit" disabled={!canSend} className="btn !min-h-[50px] px-6">
              {sendLabel}
            </button>
          </span>
        </div>
      </form>
    </div>
  );
}
