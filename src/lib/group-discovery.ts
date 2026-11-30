export type GroupSearchInput = { niche: string; city: string; state: string; keywords: string };
export type DiscoveredGroup = { name: string; url: string; description: string; publicEvidence: boolean };

export function normalizeFacebookGroupUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!/^(www\.|m\.)?facebook\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length !== 2 || parts[0]?.toLowerCase() !== "groups") return null;
    const slug = parts[1];
    if (!slug || /^(search|discover|join|feed)$/i.test(slug)) return null;
    return `https://www.facebook.com/groups/${slug}`;
  } catch {
    return null;
  }
}

function fold(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function relevantToSearch(text: string, input: GroupSearchInput) {
  const content = fold(text);
  const terms = [input.niche, input.city, input.keywords]
    .flatMap((value) => fold(value).split(/[^a-z0-9]+/))
    .filter((term) => term.length >= 4 && !["para", "com", "sobre"].includes(term));
  return terms.length === 0 || terms.some((term) => content.includes(term));
}

export function buildGroupSearchQuery(input: GroupSearchInput) {
  return [
    "site:facebook.com/groups",
    input.niche.trim(),
    input.city.trim() ? `"${input.city.trim()}"` : "",
    input.state.trim().toUpperCase(),
    input.keywords.trim(),
    '"grupo público"',
  ].filter(Boolean).join(" ").slice(0, 500);
}

type SearchRow = { url?: unknown; title?: unknown; description?: unknown };

export function parseGroupSearchResults(rows: SearchRow[], input: GroupSearchInput): DiscoveredGroup[] {
  const seen = new Set<string>();
  const groups: DiscoveredGroup[] = [];
  for (const row of rows) {
    if (typeof row.url !== "string" || typeof row.title !== "string") continue;
    const url = normalizeFacebookGroupUrl(row.url);
    const description = typeof row.description === "string" ? row.description.trim() : "";
    const text = `${row.title} ${description}`;
    if (!url || seen.has(url)) continue;
    if (/grupo\s+privado|private\s+group/i.test(text) || !relevantToSearch(text, input)) continue;
    seen.add(url);
    groups.push({
      name: row.title.replace(/\s*[|–-]\s*Facebook\s*$/i, "").trim(), url, description,
      publicEvidence: /grupo\s+p[úu]blico|public\s+group/i.test(text),
    });
  }
  return groups;
}
