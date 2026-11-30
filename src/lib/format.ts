const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatBRL = (v: number | null | undefined) => (v == null ? "—" : brl.format(v));
export const formatDate = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Returns the last `days` calendar days (oldest first) as dd/MM labels with a yyyy-MM-dd key. */
export function lastDays(days: number, now = new Date()) {
  const out: { key: string; label: string }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push({ key, label: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` });
  }
  return out;
}

/** Counts ISO timestamps per local day over the last `days` days. */
export function countPerDay(timestamps: string[], days: number, now = new Date()) {
  const buckets = lastDays(days, now).map((d) => ({ ...d, total: 0 }));
  const index = new Map(buckets.map((b, i) => [b.key, i]));
  for (const ts of timestamps) {
    const d = new Date(ts);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const i = index.get(key);
    if (i !== undefined) buckets[i]!.total++;
  }
  return buckets;
}

/** Inserts `snippet` into `text` at [start, end] (or appends at the end when omitted). */
export function insertAtSelection(text: string, snippet: string, start?: number | null, end?: number | null) {
  const safeStart = start != null && start >= 0 && start <= text.length ? start : text.length;
  const safeEnd = end != null && end >= safeStart && end <= text.length ? end : safeStart;
  return {
    value: `${text.slice(0, safeStart)}${snippet}${text.slice(safeEnd)}`,
    cursor: safeStart + snippet.length,
  };
}
