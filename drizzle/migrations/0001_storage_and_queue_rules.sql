
CREATE POLICY "media own read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "media own insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "media own update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "media own delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE UNIQUE INDEX scheduled_tasks_unique_target ON public.scheduled_tasks (campaign_id, product_id, group_id);
