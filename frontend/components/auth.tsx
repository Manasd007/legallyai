"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { SIGN_IN_ENDED } from "@/components/api";
import { PlainError } from "@/lib/errors";
import { forgetReturn, takeReturn } from "@/lib/returnTo";
import { arrivedFromSignIn, endSession, supabase, supabaseEnabled } from "@/lib/supabase";


type AuthUser = { id: string; email: string | null };

const SWITCHED_OFF = "Sign-in is switched off here.";

function signInProblem(error: { code?: string; status?: number }): PlainError {
  console.error(error);
  switch (error.code) {
    case "email_address_invalid":
    case "validation_failed":
      return new PlainError("That email address doesn’t look right. Please check it and try again.");
    case "email_address_not_authorized":
    case "signup_disabled":
    case "otp_disabled":
      return new PlainError("A sign-in link can’t be sent to this address. Please try another one.");
    case "email_provider_disabled":
    case "provider_disabled":
      return new PlainError("This way of signing in is switched off. Please try the other one.");
    case "user_banned":
      return new PlainError("This account can’t sign in.");
  }
  if (error.status === 429) {
    return new PlainError("Too many sign-in links were asked for. Please wait a few minutes and try again.");
  }
  return new PlainError("Sign-in isn’t responding right now. Please check your internet and try again in a minute.");
}

function resolveRedirect(redirectTo?: string): string | undefined {
  if (typeof window === "undefined") return undefined;
  if (!redirectTo) return window.location.origin;
  return redirectTo.startsWith("http") ? redirectTo : `${window.location.origin}${redirectTo}`;
}

type Ctx = {
  user: AuthUser | null;
  ready: boolean;
  enabled: boolean;
  ended: boolean;
  signInWithEmail: (email: string, redirectTo?: string) => Promise<void>;
  signInWithGoogle: (redirectTo?: string) => Promise<void>;
  leaving: boolean;
  signOut: (comingBack?: boolean) => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  const [ended, setEnded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const arrived = useRef(arrivedFromSignIn);
  const router = useRouter();

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      setUser(u ? { id: u.id, email: u.email ?? null } : null);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      setUser(u ? { id: u.id, email: u.email ?? null } : null);
      setEnded(false);
      if (u) setLeaving(false);
    });
    const onEnded = () => setEnded(true);
    window.addEventListener(SIGN_IN_ENDED, onEnded);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener(SIGN_IN_ENDED, onEnded);
    };
  }, []);

  useEffect(() => {
    if (!user || !arrived.current) return;
    arrived.current = false;
    router.replace(takeReturn() ?? window.location.pathname + window.location.search);
  }, [user, router]);

  const signInWithEmail = useCallback(async (email: string, redirectTo?: string) => {
    if (!supabase) throw new PlainError(SWITCHED_OFF);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: resolveRedirect(redirectTo) },
    });
    if (error) throw signInProblem(error);
  }, []);

  const signInWithGoogle = useCallback(async (redirectTo?: string) => {
    if (!supabase) throw new PlainError(SWITCHED_OFF);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: resolveRedirect(redirectTo) },
    });
    if (error) throw signInProblem(error);
  }, []);

  const signOut = useCallback(async (comingBack = false) => {
    setLeaving(!comingBack);
    forgetReturn();
    await endSession();
    setUser(null);
    setEnded(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, ready, enabled: supabaseEnabled, ended, leaving, signInWithEmail, signInWithGoogle, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
