"use client";



import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseEnabled = Boolean(url && anonKey);

export const arrivedFromSignIn =
  typeof window !== "undefined" && /[#&]access_token=/.test(window.location.hash);

export const supabase: SupabaseClient | null = supabaseEnabled
  ? createClient(url as string, anonKey as string, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

export async function endSession(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut().catch((failure) => ({ error: failure }));
  if (!error) return;
  try {
    localStorage.removeItem(`sb-${new URL(url as string).hostname.split(".")[0]}-auth-token`);
  } catch {}
}

export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
