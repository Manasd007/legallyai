import { FileWarning } from "lucide-react";

export type PageReport = {
  total_pages: number;
  pages_read: number;
  failed_pages: number[];
  skipped_pages: number[];
  empty_pages: number[];
};

function named(pages: number[]): string {
  const runs: [number, number][] = [];
  for (const page of [...pages].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && page === last[1] + 1) last[1] = page;
    else runs.push([page, page]);
  }
  const parts = runs.flatMap(([from, to]) =>
    to - from > 1 ? [`${from} to ${to}`] : from === to ? [`${from}`] : [`${from}`, `${to}`],
  );
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `${pages.length === 1 ? "page" : "pages"} ${list}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function UnreadPages({ report }: { report?: PageReport | null }) {
  if (!report) return null;
  const { total_pages: total, failed_pages: failed, skipped_pages: skipped, empty_pages: empty } = report;
  const unread = [...failed, ...skipped];
  if (!unread.length && !empty.length) return null;
  const only = empty.length === 1 && !unread.length;

  return (
    <div role="alert" className="flex max-w-[50rem] gap-3 bg-mark px-5 py-4 text-markink">
      <FileWarning className="h-6 w-6 shrink-0" strokeWidth={1.8} aria-hidden />
      <div className="space-y-2">
        <p>
          <b className="font-semibold">
            {unread.length > 0
              ? `${capital(named(unread))} of ${total} ${unread.length === 1 ? "was" : "were"} not read.`
              : `No text was found on ${named(empty)} of ${total}.`}
          </b>{" "}
          {unread.length > 0 && empty.length > 0 && `No text was found on ${named(empty)} either. `}
          {unread.length > 0
            ? "A time limit, date or amount on a missing page will not appear below."
            : `${only ? "It" : "They"} may be blank. If not, a time limit, date or amount there will not appear below.`}
        </p>
        <p>
          {skipped.length > 0 && "Only the first pages of a long scan are read. Upload the rest as a separate file. "}
          {failed.length > 0 && "For a page that could not be read, upload a clear photo of it. "}
          Check these pages yourself.
        </p>
      </div>
    </div>
  );
}
