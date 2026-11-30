ALTER TABLE public.campaigns ADD COLUMN selected_media_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE public.scheduled_tasks ADD COLUMN selected_media_ids uuid[];
COMMENT ON COLUMN public.campaigns.selected_media_ids IS 'Explicit media selection for this campaign; empty means no media selected.';
COMMENT ON COLUMN public.scheduled_tasks.selected_media_ids IS 'NULL inherits campaign media filtered to task product; explicit array overrides, including empty.';