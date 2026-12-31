"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Aisle } from "@/components/home/Aisle";
import { useSession } from "@/components/session";
import { Header } from "@/components/site/Header";

export function Hero() {
  const router = useRouter();
  const { startAssessment } = useSession();
  const [facts, setFacts] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const words = useRef<HTMLFormElement>(null);
  const ripple = useRef<() => void>(() => undefined);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!facts.trim()) {
      box.current?.focus();
      return;
    }
    startAssessment(facts);
    router.push("/workspace/assess");
  }

  return (
    <section className="aisle">
      <div className="aisle-front">
        <Header />
        <div className="aisle-words">
          <h1>See how the Supreme Court decided cases like yours.</h1>
          <form ref={words} onSubmit={submit} className="mx-auto mt-[clamp(14px,2.6svh,30px)] max-w-[600px]">
            <label htmlFor="facts" className="mx-auto block max-w-[25em] text-[18px] lg:text-[19px]">
              Write down what happened, and read the closest of 2,000 Supreme Court of India judgments.
            </label>
            <div className="mt-4 grid sm:grid-cols-[1fr_auto]">
              <textarea
                id="facts"
                ref={box}
                rows={1}
                value={facts}
                onChange={(e) => {
                  setFacts(e.target.value);
                  ripple.current();
                }}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && submit(e)}
                placeholder="My landlord has kept my deposit…"
                className="max-h-[168px] min-h-[60px] w-full resize-none bg-field px-4 py-[17px] text-left leading-[26px] [field-sizing:content] placeholder:text-soft"
              />
              <button type="submit" className="btn min-h-[52px] px-7">
                Get an assessment
              </button>
            </div>
            <p className="mt-3 text-[15px] text-soft">You sign in first. This is legal research, not legal advice.</p>
          </form>
        </div>
      </div>
      <Aisle words={words} ripple={ripple} />
    </section>
  );
}
