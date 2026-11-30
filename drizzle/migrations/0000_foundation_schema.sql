
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile select" ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) = id);
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);
CREATE TRIGGER profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.niches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  name text NOT NULL,
  color text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX niches_user_idx ON public.niches(user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.niches TO authenticated;
GRANT ALL ON public.niches TO service_role;
ALTER TABLE public.niches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "niches select" ON public.niches FOR SELECT TO authenticated USING (user_id IS NULL OR user_id = (select auth.uid()));
CREATE POLICY "niches insert" ON public.niches FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "niches update" ON public.niches FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "niches delete" ON public.niches FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
INSERT INTO public.niches (name) VALUES
('Ofertas e promoções'),('Achadinhos'),('Eletrônicos'),('Casa e decoração'),('Beleza e cuidados pessoais'),('Moda'),('Informática'),('Ferramentas'),('Automotivo'),('Bebês e crianças'),('Classificados'),('Compras e vendas');

CREATE TABLE public.facebook_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  description text,
  profile_url text,
  notes text,
  usage_preferences text,
  status text NOT NULL DEFAULT 'ativo',
  last_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  url text,
  niche_id uuid REFERENCES public.niches(id) ON DELETE SET NULL,
  category text,
  description text,
  member_count integer,
  facebook_profile_id uuid REFERENCES public.facebook_profiles(id) ON DELETE SET NULL,
  rules text,
  post_frequency text,
  recommended_times text,
  rules_verified boolean NOT NULL DEFAULT false,
  commercial_allowed boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'ativo',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.group_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  rule text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  description text,
  original_price numeric(12,2),
  promo_price numeric(12,2),
  discount_percent numeric(5,2),
  product_url text,
  affiliate_url text,
  image_url text,
  category text,
  niche_id uuid REFERENCES public.niches(id) ON DELETE SET NULL,
  features text,
  notes text,
  status text NOT NULL DEFAULT 'ativo',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  facebook_profile_id uuid REFERENCES public.facebook_profiles(id) ON DELETE SET NULL,
  planned_at timestamptz,
  notes text,
  status text NOT NULL DEFAULT 'rascunho',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text,
  size_bytes bigint,
  category text,
  tags text[] NOT NULL DEFAULT '{}',
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.campaign_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, product_id)
);
CREATE TABLE public.campaign_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, group_id)
);

CREATE TABLE public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  title text,
  body text NOT NULL,
  niche text,
  source text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.scheduled_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  group_id uuid REFERENCES public.groups(id) ON DELETE SET NULL,
  post_id uuid REFERENCES public.posts(id) ON DELETE SET NULL,
  scheduled_for timestamptz,
  status text NOT NULL DEFAULT 'pendente',
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.publication_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  task_id uuid REFERENCES public.scheduled_tasks(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  group_id uuid REFERENCES public.groups(id) ON DELETE SET NULL,
  facebook_profile_id uuid REFERENCES public.facebook_profiles(id) ON DELETE SET NULL,
  status text NOT NULL,
  published_url text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.performance_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  publication_log_id uuid REFERENCES public.publication_logs(id) ON DELETE CASCADE,
  likes integer, comments integer, shares integer, clicks integer, sales integer,
  commission numeric(12,2),
  source text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.ai_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  kind text NOT NULL,
  prompt text,
  output jsonb NOT NULL DEFAULT '{}'::jsonb,
  model text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.settings (
  user_id uuid PRIMARY KEY,
  ai_model text NOT NULL DEFAULT 'google/gemini-3-flash-preview',
  notifications_enabled boolean NOT NULL DEFAULT true,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['facebook_profiles','groups','group_rules','products','media','campaigns','campaign_products','campaign_groups','posts','scheduled_tasks','publication_logs','performance_metrics','ai_generations','notifications','settings']
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "own select" ON public.%I FOR SELECT TO authenticated USING (user_id = (select auth.uid()))', t);
    EXECUTE format('CREATE POLICY "own insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()))', t);
    EXECUTE format('CREATE POLICY "own update" ON public.%I FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()))', t);
    EXECUTE format('CREATE POLICY "own delete" ON public.%I FOR DELETE TO authenticated USING (user_id = (select auth.uid()))', t);
    IF t <> 'settings' THEN
      EXECUTE format('CREATE INDEX %I ON public.%I (user_id, created_at DESC)', t || '_user_created_idx', t);
    END IF;
  END LOOP;
  FOREACH t IN ARRAY ARRAY['facebook_profiles','groups','products','campaigns','posts','scheduled_tasks','settings']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t || '_updated', t);
  END LOOP;
END $$;

CREATE INDEX groups_niche_idx ON public.groups(niche_id);
CREATE INDEX groups_profile_idx ON public.groups(facebook_profile_id);
CREATE INDEX group_rules_group_idx ON public.group_rules(group_id);
CREATE INDEX products_niche_idx ON public.products(niche_id);
CREATE INDEX media_product_idx ON public.media(product_id);
CREATE INDEX media_campaign_idx ON public.media(campaign_id);
CREATE INDEX campaigns_profile_idx ON public.campaigns(facebook_profile_id);
CREATE INDEX campaign_products_product_idx ON public.campaign_products(product_id);
CREATE INDEX campaign_groups_group_idx ON public.campaign_groups(group_id);
CREATE INDEX posts_product_idx ON public.posts(product_id);
CREATE INDEX posts_campaign_idx ON public.posts(campaign_id);
CREATE INDEX tasks_campaign_idx ON public.scheduled_tasks(campaign_id);
CREATE INDEX tasks_group_idx ON public.scheduled_tasks(group_id);
CREATE INDEX tasks_product_idx ON public.scheduled_tasks(product_id);
CREATE INDEX tasks_post_idx ON public.scheduled_tasks(post_id);
CREATE INDEX tasks_user_sched_idx ON public.scheduled_tasks(user_id, scheduled_for);
CREATE INDEX logs_task_idx ON public.publication_logs(task_id);
CREATE INDEX logs_campaign_idx ON public.publication_logs(campaign_id);
CREATE INDEX logs_product_idx ON public.publication_logs(product_id);
CREATE INDEX logs_group_idx ON public.publication_logs(group_id);
CREATE INDEX logs_profile_idx ON public.publication_logs(facebook_profile_id);
CREATE INDEX metrics_log_idx ON public.performance_metrics(publication_log_id);
CREATE INDEX ai_product_idx ON public.ai_generations(product_id);

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)), NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.settings (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
