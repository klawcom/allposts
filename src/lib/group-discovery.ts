export type GroupSearchInput = { niche: string; city: string; state: string; keywords: string };
export type DiscoveredGroup = {
  name: string;
  url: string;
  description: string;
  publicEvidence: boolean;
  suggestedNicheId?: string | null;
  suggestedNicheName?: string | null;
};

const RESERVED_SLUGS = /^(search|discover|join|feed|create|categories|notifications)$/i;

export function normalizeFacebookGroupUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!/^(www\.|m\.|mbasic\.)?facebook\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length !== 2 || parts[0]?.toLowerCase() !== "groups") return null;
    const slug = parts[1];
    if (!slug || RESERVED_SLUGS.test(slug)) return null;
    return `https://www.facebook.com/groups/${slug}`;
  } catch {
    return null;
  }
}

/** Extracts the parent Facebook group URL even when search indexes a public post, about, or members subpage. */
export function extractGroupCandidateUrl(value: string): string | null {
  const exact = normalizeFacebookGroupUrl(value);
  if (exact) return exact;
  try {
    const url = new URL(value);
    if (!/^(www\.|m\.|mbasic\.)?facebook\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length < 2 || parts[0]?.toLowerCase() !== "groups") return null;
    const slug = parts[1];
    if (!slug || RESERVED_SLUGS.test(slug)) return null;
    return `https://www.facebook.com/groups/${slug}`;
  } catch {
    return null;
  }
}

function fold(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const NICHE_SYNONYMS: Record<string, string[]> = {
  ofertas: ["oferta", "promoc", "desconto", "cupom", "achadinho", "compra", "venda", "classificado", "bazar", "liquida"],
  achadinhos: ["achadinho", "oferta", "promoc", "shopee", "aliexpress", "temu", "shein", "mercado livre", "desconto"],
  eletronicos: ["eletronic", "celular", "smartphone", "fone", "gamer", "tech", "tv", "audio", "informatica"],
  informatica: ["informatica", "pc", "notebook", "computador", "hardware", "gamer", "setup", "periferico"],
  casa: ["casa", "decora", "lar", "cozinha", "moveis", "utilidade", "cama", "mesa", "banho"],
  beleza: ["beleza", "cosmetic", "perfum", "maquiagem", "skincare", "cabelo", "saude", "estetica", "suplement"],
  moda: ["moda", "roupa", "calcado", "tenis", "bolsa", "bazar", "vestuario", "look"],
  ferramentas: ["ferramenta", "oficina", "constru", "obra", "furadeira", "mecanica"],
  automotivo: ["auto", "carro", "moto", "veiculo", "som automotivo", "pecas"],
  bebes: ["bebe", "infantil", "crianca", "maternidade", "brinquedo", "enxoval"],
  classificados: ["classificado", "compra", "venda", "bazar", "desapego", "troca", "anuncio"],
  compras: ["compra", "venda", "classificado", "desapego", "ofertas", "bazar"],
};

function expandTerms(input: GroupSearchInput): string[] {
  const base = [input.niche, input.city, input.keywords]
    .flatMap((value) => fold(value).split(/[^a-z0-9]+/))
    .filter((term) => term.length >= 3 && !["para", "com", "sobre", "dos", "das"].includes(term));

  const extra: string[] = [];
  for (const term of base) {
    for (const [k, syns] of Object.entries(NICHE_SYNONYMS)) {
      if (term.includes(k) || k.includes(term)) extra.push(...syns);
    }
  }
  return [...new Set([...base, ...extra])];
}

function relevantToSearch(text: string, input: GroupSearchInput) {
  const content = fold(text);
  const terms = expandTerms(input);
  return terms.length === 0 || terms.some((term) => content.includes(term));
}

export function buildGroupSearchQuery(input: GroupSearchInput) {
  return [
    "site:facebook.com/groups",
    input.niche.trim(),
    input.city.trim() ? `"${input.city.trim()}"` : "",
    input.state.trim().toUpperCase(),
    input.keywords.trim(),
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 500);
}

/** Builds multiple complementary search queries to avoid empty/narrow results from a single strict phrase. */
export function buildGroupSearchQueries(input: GroupSearchInput): string[] {
  const niche = input.niche.trim();
  const city = input.city.trim();
  const state = input.state.trim().toUpperCase();
  const keywords = input.keywords.trim();
  const loc = [city ? `"${city}"` : "", state].filter(Boolean).join(" ");

  const queries = [
    ["site:facebook.com/groups", niche, loc, keywords].filter(Boolean).join(" "),
    [
      "site:facebook.com/groups",
      keywords || niche,
      loc,
      '(ofertas OR promocoes OR achadinhos OR classificados OR "grupo publico" OR "public group")',
    ]
      .filter(Boolean)
      .join(" "),
    city || state
      ? ["site:facebook.com/groups", niche, city || state, "(compras OR vendas OR divulgacao OR ofertas)"].filter(Boolean).join(" ")
      : ["site:facebook.com/groups", `"${niche}"`, keywords || "brasil", "(grupo OR ofertas OR achadinhos)"].filter(Boolean).join(" "),
  ];

  return [...new Set(queries.map((q) => q.trim().slice(0, 500)).filter(Boolean))];
}

/** Keyword-based niche matcher used as fallback or pre-match for imported/discovered groups. */
export function suggestNicheByKeywords<T extends { id: string; name: string }>(
  text: string,
  niches: T[],
): T | null {
  const folded = fold(text);
  if (!folded || niches.length === 0) return null;

  // Direct niche name match first
  for (const niche of niches) {
    const words = fold(niche.name)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !["para", "cuidados", "pessoais"].includes(w));
    if (words.some((w) => folded.includes(w))) return niche;
  }

  // Synonym match second
  for (const niche of niches) {
    const nf = fold(niche.name);
    for (const [key, syns] of Object.entries(NICHE_SYNONYMS)) {
      if (nf.includes(key) && syns.some((s) => folded.includes(s))) {
        return niche;
      }
    }
  }
  return null;
}

type SearchRow = { url?: unknown; title?: unknown; description?: unknown };

export function parseGroupSearchResults(rows: SearchRow[], input: GroupSearchInput): DiscoveredGroup[] {
  const seen = new Set<string>();
  const groups: DiscoveredGroup[] = [];
  for (const row of rows) {
    if (typeof row.url !== "string" || typeof row.title !== "string") continue;
    const url = extractGroupCandidateUrl(row.url);
    const description = typeof row.description === "string" ? row.description.trim() : "";
    const text = `${row.title} ${description}`;
    if (!url || seen.has(url)) continue;
    if (/grupo\s+privado|private\s+group/i.test(text) || !relevantToSearch(text, input)) continue;
    seen.add(url);
    const cleanName = row.title
      .replace(/\s*[|–-]\s*Facebook\s*$/i, "")
      .replace(/^\(\d+\)\s*/, "")
      .trim();
    groups.push({
      name: cleanName || url.split("/").pop() || "Grupo do Facebook",
      url,
      description,
      publicEvidence: /grupo\s+p[úu]blico|public\s+group/i.test(text),
    });
  }
  return groups.sort((a, b) => Number(b.publicEvidence) - Number(a.publicEvidence));
}
