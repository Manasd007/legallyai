const SPINES = [
  ["k0", 26, 74],
  ["k0", 14, 66],
  ["k1", 20, 78],
  ["k2", 12, 62],
  ["k0", 30, 72],
  ["k3", 10, 68],
  ["k1", 16, 74],
] as const;

export function ShelfLoading({ label = "Opening your workspace" }: { label?: string }) {
  return (
    <div role="status" className="grid justify-items-center gap-4">
      <div aria-hidden className="flex h-[84px] items-end gap-[2px] border-b-[6px] border-[#7b4b37] px-3">
        {SPINES.map(([cover, width, height], i) => (
          <i
            key={i}
            className={`${cover} shelving block`}
            style={{ width, height, "--i": i } as React.CSSProperties}
          />
        ))}
      </div>
      <p className="font-semibold">{label}</p>
    </div>
  );
}
