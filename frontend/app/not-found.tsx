import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/site/Header";

export const metadata: Metadata = { title: "Not on this shelf" };

const LEFT = [
  ["k0", 58, 92],
  ["k1", 34, 84],
  ["k0", 46, 96],
  ["k2", 26, 80],
  ["k3", 40, 90],
  ["k0", 30, 86],
  ["k1", 52, 94],
] as const;
const RIGHT = [
  ["k0", 42, 90],
  ["k2", 54, 96],
  ["k0", 28, 82],
  ["k1", 36, 92],
  ["k0", 60, 88],
  ["k3", 30, 94],
  ["k0", 44, 86],
  ["k2", 38, 92],
] as const;

function Spine({ book: [cover, width, height], className = "" }: { book: (typeof LEFT | typeof RIGHT)[number]; className?: string }) {
  return <i className={`${cover} volume shrink-0 ${className}`} style={{ width: `clamp(${width / 2}px, ${width / 14}vw, ${width * 1.5}px)`, height: `${height}%` }} />;
}

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex flex-1 flex-col justify-between">
        <div className="page-width py-[clamp(28px,5vw,72px)]">
          <h1 className="text-[clamp(44px,8vw,132px)] leading-[0.95]">Not on this shelf.</h1>
          <p className="mt-5 max-w-[34rem] text-[clamp(18px,1.5vw,22px)]">
            There’s no page at this address. The link may be old, or it may have been typed wrong.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className="btn">
              Go to the home page
            </Link>
            <Link href="/workspace/assess" className="btn-plain">
              Open the workspace
            </Link>
          </div>
        </div>
        <div aria-hidden className="overflow-hidden bg-wall pt-10">
          <div className="flex h-[clamp(170px,30vh,340px)] items-end justify-center gap-[3px] border-b-[14px] border-[#7b4b37]">
            {LEFT.map((book, i) => (
              <Spine key={i} book={book} className={i === LEFT.length - 1 ? "tipping" : ""} />
            ))}
            <span className="w-[clamp(90px,14vw,230px)] shrink-0" />
            {RIGHT.map((book, i) => (
              <Spine key={i} book={book} />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
