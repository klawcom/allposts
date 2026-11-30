import {
  LayoutDashboard, Package, Users, UserCircle, Megaphone, Send, CalendarDays,
  Image, Sparkles, BarChart3, Settings, Tags, Stethoscope, type LucideIcon,
} from "lucide-react";
import type { LinkProps } from "@tanstack/react-router";

export type NavItem = { title: string; url: NonNullable<LinkProps["to"]>; icon: LucideIcon };

export const NAV_ITEMS: NavItem[] = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Produtos", url: "/products", icon: Package },
  { title: "Meus grupos", url: "/groups", icon: Users },
  { title: "Nichos", url: "/niches", icon: Tags },
  { title: "Perfis do Facebook", url: "/profiles", icon: UserCircle },
  { title: "Campanhas", url: "/campaigns", icon: Megaphone },
  { title: "Publicações", url: "/publications", icon: Send },
  { title: "Calendário", url: "/calendar", icon: CalendarDays },
  { title: "Biblioteca de mídia", url: "/media", icon: Image },
  { title: "Inteligência Artificial", url: "/ai", icon: Sparkles },
  { title: "Relatórios", url: "/reports", icon: BarChart3 },
  { title: "Configurações", url: "/settings", icon: Settings },
  { title: "Diagnóstico", url: "/diagnostics", icon: Stethoscope },
];
