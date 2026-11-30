/** Ranks items by count, highest first. */
export function topCounts<T>(rows: T[], key: (r: T) => string | null | undefined, limit = 5) {
  const m = new Map<string, number>();
  for (const r of rows) { const k = key(r); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, total]) => ({ name, total }));
}

/** Serializes rows to CSV with ; separator (Excel pt-BR friendly) and quoted fields. */
export function toCsv(rows: Record<string, string | number | null>[]) {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]!);
  const esc = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [keys.map(esc).join(";"), ...rows.map((r) => keys.map((k) => esc(r[k] ?? null)).join(";"))].join("\n");
}

export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob(["\ufeff" + text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
