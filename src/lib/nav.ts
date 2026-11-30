import {
  LayoutDashboard, Package, Users, UserCircle, Megaphone, Send, CalendarDays,
  Image, Sparkles, BarChart3, Settings, type LucideIcon,
} from "lucide-react";

export type NavItem = { title: string; url?: "/dashboard"; icon: LucideIcon; stage: number };

// Items without url are planned for a later stage and render disabled ("Em breve").
export const NAV_ITEMS: NavItem[] = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard, stage: 1 },
  { title: "Produtos", icon: Package, stage: 2 },
  { title: "Meus grupos", icon: Users, stage: 2 },
  { title: "Perfis do Facebook", icon: UserCircle, stage: 2 },
  { title: "Campanhas", icon: Megaphone, stage: 3 },
  { title: "Publicações", icon: Send, stage: 5 },
  { title: "Calendário", icon: CalendarDays, stage: 6 },
  { title: "Biblioteca de mídia", icon: Image, stage: 6 },
  { title: "Inteligência Artificial", icon: Sparkles, stage: 4 },
  { title: "Relatórios", icon: BarChart3, stage: 7 },
  { title: "Configurações", icon: Settings, stage: 8 },
];
