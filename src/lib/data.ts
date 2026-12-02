import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getMetaPagesStatus } from "./meta-pages.functions";

export const useNiches = () =>
  useQuery({
    queryKey: ["niches"],
    queryFn: async () => {
      const { data, error } = await supabase.from("niches").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

export const useFbProfiles = () =>
  useQuery({
    queryKey: ["facebook_profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("facebook_profiles").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

export const useProducts = () =>
  useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*, niches(name)").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const useGroups = () =>
  useQuery({
    queryKey: ["groups"],
    queryFn: async () => {
      const { data, error } = await supabase.from("groups").select("*, niches(name), facebook_profiles(name)").order("name");
      if (error) throw error;
      return data;
    },
  });

export const useCampaigns = () =>
  useQuery({
    queryKey: ["campaigns"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("campaigns")
        .select("*, facebook_profiles(name), campaign_products(count), campaign_groups(count)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const useMedia = () =>
  useQuery({
    queryKey: ["media"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("media")
        .select("*, products(name), campaigns(name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const useMetaPages = () => {
  const fn = useServerFn(getMetaPagesStatus);
  return useQuery({
    queryKey: ["meta-pages"],
    queryFn: () => fn(),
    staleTime: 5 * 60 * 1000,
  });
};

export const toNumber = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(",", ".").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
export const toText = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s ? s : null;
};

/** Discount % from original and promotional prices, rounded to 1 decimal; null when not computable. */
export function computeDiscount(original: number | null, promo: number | null) {
  if (!original || promo == null || original <= 0 || promo > original) return null;
  return Math.round(((original - promo) / original) * 1000) / 10;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erro inesperado");
