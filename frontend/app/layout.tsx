import type { Metadata, Viewport } from "next";
import { Anek_Latin, Rozha_One, STIX_Two_Text } from "next/font/google";
import { AuthProvider } from "@/components/auth";
import { SessionProvider } from "@/components/session";
import { JudgmentProvider } from "@/components/shelf/Judgment";
import { PageCounts } from "@/components/site/PageCounts";
import { RouteBar } from "@/components/site/RouteBar";
import "./globals.css";

const show = Rozha_One({ subsets: ["latin"], weight: "400", variable: "--font-show", display: "swap" });
const print = STIX_Two_Text({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-print", display: "swap" });
const ui = Anek_Latin({ subsets: ["latin"], variable: "--font-ui", display: "swap" });

const DESCRIPTION =
  "Write down what happened. Legally AI searches 2,000 Supreme Court of India judgments, pulls out the similar ones, and shows you the lines it is relying on. Legal research, not legal advice.";

export const metadata: Metadata = {
  title: { default: "Legally AI: how the Supreme Court decided cases like yours", template: "%s | Legally AI" },
  description: DESCRIPTION,
  openGraph: { siteName: "Legally AI", type: "website", locale: "en_IN", description: DESCRIPTION },
  twitter: { card: "summary_large_image" },
  referrer: "strict-origin",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#170d0f" },
  ],
};

const THEME =
  "(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme:dark)').matches))document.documentElement.classList.add('dark')}catch(e){}})();";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${show.variable} ${print.variable} ${ui.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>
        <RouteBar />
        <AuthProvider>
          <SessionProvider>
            <JudgmentProvider>{children}</JudgmentProvider>
          </SessionProvider>
        </AuthProvider>
        <PageCounts />
      </body>
    </html>
  );
}
