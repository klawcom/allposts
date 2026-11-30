export type QueueItem = { product_id: string; group_id: string; scheduled_for: string | null; position: number };

/**
 * Builds one task per product×group pair, skipping pairs already queued.
 * Tasks are spaced `intervalMin` minutes apart starting at `start` (null start → unscheduled).
 */
export function buildQueue(productIds: string[], groupIds: string[], start: Date | null, intervalMin: number, existing: { product_id: string | null; group_id: string | null }[] = []): QueueItem[] {
  const taken = new Set(existing.map((e) => `${e.product_id}|${e.group_id}`));
  const out: QueueItem[] = [];
  let i = existing.length;
  for (const g of groupIds) for (const p of productIds) {
    if (taken.has(`${p}|${g}`)) continue;
    taken.add(`${p}|${g}`);
    out.push({ product_id: p, group_id: g, position: i, scheduled_for: start ? new Date(start.getTime() + i * intervalMin * 60000).toISOString() : null });
    i++;
  }
  return out;
}

/** Groups that received a publication less than `hours` ago (frequency alert). */
export function recentlyPostedGroups(logs: { group_id: string | null; created_at: string; status: string }[], hours: number, now = Date.now()) {
  const limit = now - hours * 3600000;
  return new Set(logs.filter((l) => l.status === "publicado" && l.group_id && new Date(l.created_at).getTime() >= limit).map((l) => l.group_id!));
}

/** Default text for a product when no saved post exists. Never invents data: only uses stored fields. */
export function defaultPostText(p: { name: string; promo_price: number | null; original_price: number | null; discount_percent: number | null; affiliate_url: string | null; product_url: string | null }) {
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const lines = [`🔥 ${p.name}`];
  if (p.promo_price != null && p.original_price != null) lines.push(`De ${brl(p.original_price)} por ${brl(p.promo_price)}${p.discount_percent != null ? ` (-${p.discount_percent}%)` : ""}`);
  else if (p.promo_price ?? p.original_price) lines.push(`Por ${brl((p.promo_price ?? p.original_price)!)}`);
  const link = p.affiliate_url ?? p.product_url;
  if (link) lines.push(`👉 ${link}`);
  lines.push("#publi Link de afiliado: posso receber comissão por compras.");
  return lines.join("\n");
}
