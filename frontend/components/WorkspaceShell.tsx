"use client";

import Link from "next/link";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth";
import { useSession } from "@/components/session";
import { AccountPanel, HistoryPanel } from "@/components/SidebarHistory";
import { ShelfLoading } from "@/components/shelf/Loading";
import { Wordmark } from "@/components/site/Header";
import { ThemeToggle } from "@/components/ThemeToggle";

const COLLAPSED = "ws-sidebar-collapsed";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, ready, enabled, ended, leaving } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const closeDrawer = () => drawer.current?.close();

  useEffect(() => {
    drawer.current?.close();
  }, [pathname]);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSED) === "1");
    } catch {}
  }, []);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED, next ? "1" : "0");
    } catch {}
  }

  useEffect(() => {
    if (!enabled || !ready || user) return;
    const back = leaving ? pathname : pathname + window.location.search;
    router.replace(`/login?next=${encodeURIComponent(back)}`);
  }, [enabled, ready, user, leaving, pathname, router]);

  if (enabled && (!ready || !user)) {
    return (
      <div className="grid min-h-screen place-items-center">
        <ShelfLoading />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="flex h-[60px] items-center justify-between pl-[18px] pr-2 lg:hidden">
        <Wordmark />
        <button
          type="button"
          onClick={() => drawer.current?.showModal()}
          aria-label="Open your matters"
          className="btn-icon"
        >
          <Menu className="h-6 w-6" strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <dialog ref={drawer} aria-label="Your matters" className="drawer">
        <Sidebar onNavigate={closeDrawer}>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close"
            className="btn-icon"
          >
            <X className="h-6 w-6" strokeWidth={1.75} aria-hidden />
          </button>
        </Sidebar>
      </dialog>

      <aside
        aria-label="Your matters"
        inert={collapsed}
        className={`fixed inset-y-0 left-0 z-30 hidden w-[288px] bg-field transition-transform duration-300 ease-out lg:block ${
          collapsed ? "-translate-x-full" : ""
        }`}
      >
        <Sidebar>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Hide your matters"
            title="Hide your matters"
            className="btn-icon"
          >
            <PanelLeftClose className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          </button>
        </Sidebar>
      </aside>
      {collapsed && (
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label="Show your matters"
          title="Show your matters"
          className="btn-icon fixed left-3 top-4 z-30 hidden lg:grid"
        >
          <PanelLeftOpen className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </button>
      )}
      <div className={collapsed ? "lg:pl-[60px]" : "lg:pl-[288px]"}>
        <div className="sticky top-0 z-20">
          {enabled && ended && <SignInEnded />}
          <NotSaved />
        </div>
        {children}
      </div>
    </div>
  );
}

function SignInEnded() {
  const { signOut } = useAuth();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-mark px-[max(18px,3.2vw)] py-3 text-markink"
    >
      <p className="max-w-[46rem]">
        <b className="font-semibold">Your sign-in has ended.</b> Copy anything you haven’t sent yet, then sign in again.
      </p>
      <button type="button" onClick={() => signOut(true)} className="btn">
        Sign in again
      </button>
    </div>
  );
}

function NotSaved() {
  const { unsaved, lost, dismissLost, saveAgain } = useSession();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!unsaved.length && !lost) return null;

  async function save() {
    setSaving(true);
    setProblem(await saveAgain());
    setSaving(false);
  }

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-mark px-[max(18px,3.2vw)] py-3 text-markink"
    >
      {unsaved.length ? (
        <>
          <p className="max-w-[46rem]">
            <b className="font-semibold">Your latest work isn’t saved.</b>{" "}
            {problem ?? "Keep this page open, and try saving it again in a minute."}
          </p>
          <button type="button" onClick={save} disabled={saving} className="btn">
            {saving ? "Saving…" : "Save again"}
          </button>
        </>
      ) : (
        <>
          <p className="max-w-[46rem]">
            <b className="font-semibold">Some of your work can’t be saved any more.</b> Copy anything you want to keep.
          </p>
          <button type="button" onClick={dismissLost} className="btn">
            Close
          </button>
        </>
      )}
    </div>
  );
}

export function WorkspaceLoading() {
  return (
    <WorkspaceShell>
      <div className="grid min-h-[70vh] place-items-center">
        <ShelfLoading />
      </div>
    </WorkspaceShell>
  );
}

function Sidebar({ onNavigate, children }: { onNavigate?: () => void; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col pt-3">
      <div className="flex items-center pl-6 pr-2">
        <Wordmark className="mr-auto" />
        <ThemeToggle />
        {children}
      </div>
      <OpenMatter />
      <HistoryPanel onNavigate={onNavigate} />
      <div className="mt-auto px-6 pb-4 pt-3">
        <AccountPanel />
        <div className="flex gap-6 text-[15px]">
          <Link href="/" onClick={onNavigate} className="plain-link inline-flex min-h-[44px] items-center">
            Back to home
          </Link>
          <Link href="/privacy" onClick={onNavigate} className="plain-link inline-flex min-h-[44px] items-center">
            Privacy
          </Link>
        </div>
      </div>
    </div>
  );
}

function OpenMatter() {
  const { user } = useAuth();
  const { matter, ready } = useSession();

  if (!ready || user) return null;

  return (
    <div className="px-6 pt-5">
      <h2 className="font-sans text-[15px] tracking-normal text-soft">{matter ? "Open now" : "No matter open"}</h2>
      <p className={matter ? "mt-1 line-clamp-6 font-print text-[17px] leading-snug" : "mt-1 text-[15px] leading-snug text-soft"}>
        {matter ?? "Write down the facts in any tool and the others will use them too."}
      </p>
    </div>
  );
}
