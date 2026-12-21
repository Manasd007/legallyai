import type { Metadata } from "next";
import { Newsreader, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import { SmoothScroll } from "@/components/SmoothScroll";
import { SessionProvider } from "@/components/session";
import { AuthProvider } from "@/components/auth";
import { RouteLoader } from "@/components/RouteLoader";
import { Analytics } from "@vercel/analytics/next";

const serif = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Legally AI | Legal intelligence grounded in Indian precedent",
  description:
    "Case assessment, legal research and statute finding, grounded in Supreme Court of India judgments. Every answer verified against its sources. Legal research, not legal advice.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme:dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}})();",
          }}
        />
      </head>
      <body>
        <RouteLoader />
        <AuthProvider>
          <SessionProvider>
            <SmoothScroll>{children}</SmoothScroll>
          </SessionProvider>
        </AuthProvider>
        <Analytics />
      </body>
    </html>
  );
}
