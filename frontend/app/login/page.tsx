"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { BrandLoader } from "@/components/BrandLoader";
import { useAuth } from "@/components/auth";


function safeNext(raw: string | null): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return "/workspace/assess";
}

export default function Login() {
  const { user, ready, enabled, signInWithEmail, signInWithGoogle } = useAuth();
  const router = useRouter();

  const [next, setNext] = useState("/workspace/assess");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNext(safeNext(params.get("next")));
  }, []);

  useEffect(() => {
    if (ready && user) router.replace(next);
  }, [ready, user, next, router]);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await signInWithEmail(email, next);
      setSent(true);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Couldn't send the link.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready || user) {
    return (
      <main className="grid min-h-screen place-items-center">
        <BrandLoader />
      </main>
    );
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="band relative hidden flex-col justify-between overflow-hidden p-12 lg:flex">
        <Link href="/" className="font-serif text-[22px] text-cream">Legally AI</Link>
        <div>
          <p className="max-w-md font-serif text-[2.6rem] font-light leading-[1.1] tracking-[-0.02em] text-cream">
            Legal intelligence, grounded in precedent.
          </p>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-cream/55">
            Case assessment, legal research and statute finding across 2,000 Supreme Court of India
            judgments, with every answer checked against its sources.
          </p>
        </div>
        <p className="text-xs text-cream/35">Legal research, not legal advice.</p>
      </aside>

      <div className="grid place-items-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="flex justify-center lg:hidden">
          <Logo withText textClassName="text-3xl" />
        </div>

        <div className="mt-8 lg:mt-0">
          <h1 className="font-serif text-4xl font-light tracking-[-0.02em] text-ink">Sign in</h1>
          <p className="mt-2 text-sm text-ink/60">
            Access your workspace and saved matters.
          </p>

          {!enabled ? (
            <div className="mt-6 rounded border-2 border-dashed border-ink/25 bg-surface/40 p-4 text-sm text-ink/60">
              Sign-in is unavailable in this environment.
            </div>
          ) : sent ? (
            <div className="mt-6 rounded border border-gold-500/25 bg-gold-400/[0.08] p-4 text-sm leading-relaxed text-ink/75">
              A sign-in link has been sent to <span className="font-semibold">{email}</span>. Open it on
              this device to continue to your workspace.
            </div>
          ) : (
            <>
              <form onSubmit={sendLink} className="mt-6 flex flex-col gap-3">
                <label className="text-sm font-medium text-ink/70">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@firm.com"
                  autoFocus
                  className="rounded-md border border-ink/[0.07] bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-ink/40 focus:border-ink/40 focus:ring-2 focus:ring-ink/10"
                />
                <button type="submit" disabled={busy || !email.trim()} className="btn-primary justify-center px-4 py-2.5 text-sm">
                  {busy ? "Sending…" : "Continue with email"}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3 text-xs text-ink/35">
                <span className="h-px flex-1 bg-ink/10" /> or <span className="h-px flex-1 bg-ink/10" />
              </div>

              <button
                onClick={() => signInWithGoogle(next).catch((e) => setErr(e.message))}
                className="btn-ghost w-full justify-center px-4 py-2.5 text-sm"
              >
                Continue with Google
              </button>

              {err && <p className="mt-3 text-xs text-red-600/80">{err}</p>}
            </>
          )}
        </div>

        <p className="mt-8 text-xs text-ink/45">
          <Link href="/" className="hover:text-ink/70">Back to home</Link>
        </p>
      </div>
      </div>
    </main>
  );
}
