"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth";
import { ShelfLoading } from "@/components/shelf/Loading";
import { useWall } from "@/components/shelf/useWall";
import { useWallTag } from "@/components/shelf/WallTag";
import { Wordmark } from "@/components/site/Header";
import { ThemeToggle } from "@/components/ThemeToggle";
import { plainly } from "@/lib/errors";
import { rememberReturn, safePath } from "@/lib/returnTo";

export function SignIn() {
  const { user, ready, enabled, signInWithEmail, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [next, setNext] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNext(safePath(new URLSearchParams(window.location.search).get("next")));
  }, []);

  useEffect(() => {
    if (ready && user && next) router.replace(next);
  }, [ready, user, next, router]);

  function landing() {
    const to = next ?? safePath(null);
    rememberReturn(to);
    return to.split("?")[0];
  }

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithEmail(email, landing());
      setSent(true);
    } catch (failure) {
      setError(plainly(failure, "The link couldn’t be sent. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  if (!ready || user) {
    return (
      <main className="grid min-h-screen place-items-center">
        <ShelfLoading />
      </main>
    );
  }

  return (
    <main className="grid min-h-screen max-lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(440px,1fr)_1.5fr]">
      <div className="flex flex-col px-[max(18px,4vw)] pb-10 pt-3">
        <div className="flex items-center justify-between">
          <Wordmark />
          <ThemeToggle />
        </div>
        <div className="my-auto w-full max-w-[26rem] py-12">
          <h1 className="text-[clamp(44px,5vw,76px)] leading-[0.98]">Sign in</h1>
          <p className="mt-3">
            Your matters are saved to your account, so you can come back to them. If you’re new, this makes an account too.{" "}
            <Link href="/privacy" className="text-link">
              What happens to what you write
            </Link>
          </p>
          {!enabled ? (
            <p className="mt-7 bg-field px-5 py-4">
              Sign-in is switched off here.{" "}
              <Link href="/workspace/assess" className="text-link">
                Go to the workspace
              </Link>
            </p>
          ) : sent ? (
            <p role="status" className="mt-7 bg-mark px-5 py-4 text-markink">
              A sign-in link is on its way to <b className="font-semibold">{email}</b>. Open it on this device.
            </p>
          ) : (
            <div className="mt-7 grid gap-3">
              <form onSubmit={sendLink} className="grid gap-3">
                <label htmlFor="email" className="font-semibold">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@email.com"
                  className="h-[52px] bg-panel px-4 text-[18px] shadow-[inset_0_0_0_2px_rgb(var(--ink))] placeholder:text-soft"
                />
                <button type="submit" disabled={busy || !email.trim()} className="btn !min-h-[52px]">
                  {busy ? "Sending…" : "Email me a sign-in link"}
                </button>
              </form>
              <button
                type="button"
                onClick={() =>
                  signInWithGoogle(landing()).catch((failure) =>
                    setError(plainly(failure, "Google sign-in didn’t open. Please try again.")),
                  )
                }
                className="btn-plain !min-h-[52px]"
              >
                Continue with Google
              </button>
              {error && (
                <p role="alert" className="font-semibold text-alert">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="flex gap-6">
          <Link href="/" className="plain-link inline-flex min-h-[44px] items-center">
            Back to home
          </Link>
          <Link href="/privacy" className="plain-link inline-flex min-h-[44px] items-center">
            Privacy
          </Link>
        </div>
      </div>
      <SignInWall />
    </main>
  );
}

function SignInWall() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const measure = useCallback(() => {
    const node = canvas.current;
    return { width: node?.clientWidth ?? 0, height: node?.clientHeight ?? 0, row: window.innerWidth <= 1000 ? 30 : 78 };
  }, []);
  const wall = useWall(canvas, measure);
  const tag = useWallTag(wall);

  return (
    <div
      className="on-wall relative overflow-hidden bg-wall max-lg:-order-1 max-lg:h-[132px]"
      onPointerMove={(e) => tag.move(e)}
      onPointerLeave={tag.leave}
    >
      <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
      {tag.node}
    </div>
  );
}
