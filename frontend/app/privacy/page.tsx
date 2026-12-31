import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "What Legally AI saves, which companies handle what you write, say or upload, and how to delete a matter.",
};

const COMPANIES: { name: string; does: string; gets: string; href: string }[] = [
  {
    name: "Groq",
    does: "Runs the AI models that read and answer.",
    gets: "What you write, the text of your documents, and the words of voice calls. If a page is hard to read, a picture of that page.",
    href: "https://console.groq.com/docs/your-data",
  },
  {
    name: "Supabase",
    does: "Holds the database, and signs you in.",
    gets: "Your email address and everything saved in your matters.",
    href: "https://supabase.com/privacy",
  },
  {
    name: "Hugging Face",
    does: "Hosts the server that does the work.",
    gets: "Everything you send passes through it.",
    href: "https://huggingface.co/privacy",
  },
  {
    name: "Vercel",
    does: "Hosts this website and counts page visits.",
    gets: "Everything you send passes through it. The visit counts use no cookies, and leave out which matter you had open.",
    href: "https://vercel.com/legal/privacy-notice",
  },
  {
    name: "Google",
    does: "Signs you in, if you choose “Continue with Google”. Helps connect voice calls.",
    gets: "The fact that you signed in here. For a voice call, your internet address.",
    href: "https://policies.google.com/privacy",
  },
];

const VOICE_COMPANIES: typeof COMPANIES = [
  {
    name: "Deepgram",
    does: "Turns your speech into text.",
    gets: "The sound of your voice during the call.",
    href: "https://deepgram.com/privacy",
  },
  {
    name: "Microsoft",
    does: "Turns the replies into speech.",
    gets: "The words of the replies, which can repeat what you said.",
    href: "https://www.microsoft.com/en-us/privacy/privacystatement",
  },
  {
    name: "Render",
    does: "Hosts the voice service.",
    gets: "The call passes through it.",
    href: "https://render.com/privacy",
  },
  {
    name: "Metered",
    does: "Relays the call when your network blocks a direct connection.",
    gets: "Your internet address and the call’s encrypted sound.",
    href: "https://www.metered.ca/privacy",
  },
];

const H2 = "text-[clamp(32px,4vw,62px)] leading-[1.03]";
const SPLIT = "page-width grid gap-x-[clamp(32px,6vw,110px)] gap-y-6 py-[clamp(48px,7vw,104px)] lg:grid-cols-[1fr_1.6fr]";

export default function Privacy() {
  return (
    <>
      <Header />
      <main>
        <div className="page-width pb-[clamp(36px,5vw,72px)] pt-[clamp(28px,5vw,72px)]">
          <h1 className="max-w-[11em] text-[clamp(40px,6.4vw,104px)] leading-[0.98]">What happens to what you write.</h1>
          <p className="mt-6 max-w-[42rem] text-[clamp(18px,1.5vw,22px)]">
            Your matters are saved to your account until you delete them. To answer you, Legally AI sends what you write,
            say and upload to the companies named on this page. Leave out names, addresses and numbers that the question
            doesn’t need.
          </p>
          <p className="mt-4 text-[15px] text-soft">Last changed on 30 December 2026.</p>
        </div>

        <section className="bg-field">
          <div className={SPLIT}>
            <h2 className={H2}>What is saved</h2>
            <div className="max-w-[44rem] space-y-7 text-[18px]">
              <Point title="Your matters">
                What you wrote, the answers you got, and the names of your matters.
              </Point>
              <Point title="Your documents">
                The text read from a document and the reading of it. The file itself isn’t kept.
              </Point>
              <Point title="Your voice calls">
                The write-up of the call, or your own words if there was no write-up. The sound isn’t kept.
              </Point>
              <Point title="Your account">Your email address, which is how you sign in.</Point>
              <Point title="On your device">
                Your sign-in, the matter you have open, and how you like the page to look.
              </Point>
              <p>
                While you type in the workspace, your words are also sent to our server to find the closest judgments.
                They aren’t saved until you press the button.
              </p>
            </div>
          </div>
        </section>

        <section className={SPLIT}>
          <div>
            <h2 className={H2}>Who handles it</h2>
            <p className="mt-5 max-w-[26rem]">
              These companies run parts of the service. Some of them work outside India. Each link says how that company
              treats what it receives.
            </p>
          </div>
          <div>
            <Companies list={COMPANIES} />
            <h3 className="mt-12 text-[21px] font-semibold">Only if you use a voice call</h3>
            <Companies list={VOICE_COMPANIES} />
          </div>
        </section>

        <section className="on-wall bg-wall text-[#f6ecea]">
          <div className={SPLIT}>
            <h2 className={H2}>Who can read it</h2>
            <div className="max-w-[44rem] space-y-4 text-[18px]">
              <p>Other people using Legally AI can’t open your matters, even with a link to one.</p>
              <p>
                The people who run Legally AI can open the database, so your matters aren’t hidden from them. This isn’t
                the same as talking to an advocate, whose duty to keep your secrets is protected by law.
              </p>
              <p>There are no adverts here, and no advertising trackers.</p>
            </div>
          </div>
        </section>

        <section className={SPLIT}>
          <h2 className={H2}>Deleting a matter</h2>
          <div className="max-w-[44rem] space-y-4 text-[18px]">
            <p>
              In the workspace, press the three dots beside a matter and choose Delete. Its questions, answers, documents
              and call write-ups are removed from the database straight away, and can’t be brought back.
            </p>
            <p>Some copies last a little longer:</p>
            <ul className="list-disc space-y-2.5 pl-6">
              <li>The server can hold recent answers in its working memory for up to a day.</li>
              <li>The voice service can hold the words of recent calls in its memory until it restarts or newer calls replace them.</li>
              <li>If the database has been backed up, a copy stays in the backup until that backup expires.</li>
              <li>The companies above may keep what they received for a time, under their own rules.</li>
            </ul>
            <p>There is no button yet for deleting your whole account.</p>
            <Link href="/workspace/assess" className="btn !mt-8 px-7 py-3">
              Go to your matters
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

function Point({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-[21px] font-semibold">{title}</h3>
      <p className="mt-1">{children}</p>
    </div>
  );
}

function Companies({ list }: { list: typeof COMPANIES }) {
  return (
    <ul className="mt-4 border-t-2 border-ink">
      {list.map(({ name, does, gets, href }) => (
        <li key={name} className="grid gap-x-8 gap-y-1 border-b border-ink/25 py-5 sm:grid-cols-[9rem_1fr]">
          <h4 className="text-[19px] font-semibold">{name}</h4>
          <div className="max-w-[36rem]">
            <p>{does}</p>
            <p className="mt-1">
              <span className="text-soft">Receives: </span>
              {gets}
            </p>
            <a href={href} target="_blank" rel="noopener noreferrer" className="text-link mt-1 min-h-[44px]">
              How {name} treats it
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}
