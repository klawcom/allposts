export const PRODUCT_STATUS = { ativo: "Ativo", inativo: "Inativo", esgotado: "Esgotado" } as const;
export const GROUP_STATUS = { ativo: "Ativo", inativo: "Inativo" } as const;
export const PROFILE_STATUS = { ativo: "Ativo", inativo: "Inativo", em_verificacao: "Em verificação" } as const;
export const CAMPAIGN_STATUS = {
  rascunho: "Rascunho",
  em_preparacao: "Em preparação",
  aguardando_revisao: "Aguardando revisão",
  pronta: "Pronta para publicação",
  em_andamento: "Em andamento",
  concluida: "Concluída",
  pausada: "Pausada",
  cancelada: "Cancelada",
} as const;
export const TASK_STATUS = {
  pendente: "Pendente",
  publicado: "Publicado",
  nao_permitido: "Não permitido",
  falha: "Falha",
  pulado: "Pulado",
  cancelado: "Cancelado",
} as const;
export const MEDIA_CATEGORIES = ["Foto de produto", "Arte promocional", "Vídeo", "Material de campanha", "Outro"] as const;

export const AI_IMPROVE_LABELS = {
  persuasivo: "Copy persuasiva (CTA + link)",
  emojis: "Adicionar emojis",
  reescrever: "Reescrever",
  corrigir: "Correção gramatical",
  objetivo: "Mais objetivo",
  reduzir: "Reduzir tamanho",
  titulos: "Criar títulos / ganchos",
  cta: "Criar chamadas para ação",
} as const;
export type ImproveMode = keyof typeof AI_IMPROVE_LABELS;

export const EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  { label: "Ofertas", emojis: ["🔥", "⚡", "💥", "🏷️", "💸", "🤑", "🎯", "🎁", "⭐", "💯"] },
  { label: "Ação", emojis: ["👉", "👇", "🔗", "📲", "✅", "🛒", "📢", "📌", "👀", "💬"] },
  { label: "Urgência", emojis: ["⏳", "⏰", "🚀", "✨", "🔔", "⚠️", "🚨", "💡", "🙌", "❤️"] },
  { label: "Categorias", emojis: ["📱", "🎧", "💻", "🏠", "💄", "👟", "🔧", "🚗", "👶", "🏋️"] },
];

export function label<T extends Record<string, string>>(map: T, key: string | null | undefined) {
  return (key && (map as Record<string, string>)[key]) || key || "—";
}
