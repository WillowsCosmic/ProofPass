GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.projects TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.milestones TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.test_cases TO authenticated, anon;
GRANT SELECT, INSERT ON TABLE public.audit_events TO authenticated, anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, anon;

DROP POLICY IF EXISTS "Allow API projects" ON public.projects;
CREATE POLICY "Allow API projects" ON public.projects
  FOR ALL TO authenticated, anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow API milestones" ON public.milestones;
CREATE POLICY "Allow API milestones" ON public.milestones
  FOR ALL TO authenticated, anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow API test_cases" ON public.test_cases;
CREATE POLICY "Allow API test_cases" ON public.test_cases
  FOR ALL TO authenticated, anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow API audit_events" ON public.audit_events;
CREATE POLICY "Allow API audit_events" ON public.audit_events
  FOR ALL TO authenticated, anon USING (true) WITH CHECK (true);