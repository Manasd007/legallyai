"use client";

import { Analytics } from "@vercel/analytics/next";

function pageOnly(address: string): string {
  const { origin, pathname } = new URL(address);
  return origin + pathname.replace(/^\/history\/.+/, "/history");
}

export function PageCounts() {
  return <Analytics beforeSend={(event) => ({ ...event, url: pageOnly(event.url) })} />;
}
