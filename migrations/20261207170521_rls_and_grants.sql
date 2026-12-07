-- rls_and_grants

-- rls_and_grants

-- 1. Grant base table privileges to authenticated users (and read access to anon for public certificates)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.milestones TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.test_cases TO authenticated;
GRANT SELECT, INSERT ON public.audit_events TO authenticated;

GRANT SELECT ON public.projects, public.milestones, public.test_cases, public.audit_events TO anon;

-- 2. Enable Row-Level Security on all 4 tables
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

-- 3. Projects policies: owners manage their own projects; anyone can view public project slugs
CREATE POLICY "Owners manage own projects" ON public.projects
  FOR ALL TO authenticated
  USING (owner_id = auth.uid()::text)
  WITH CHECK (owner_id = auth.uid()::text);

CREATE POLICY "Public read projects" ON public.projects
  FOR SELECT TO anon
  USING (true);

-- 4. Milestones policies: owners manage milestones in their projects; public can read verified milestones
CREATE POLICY "Owners manage milestones" ON public.milestones
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = milestones.project_id AND p.owner_id = auth.uid()::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = milestones.project_id AND p.owner_id = auth.uid()::text
    )
  );

CREATE POLICY "Public read verified milestones" ON public.milestones
  FOR SELECT TO anon
  USING (status = 'VERIFIED');

-- 5. Test Cases policies: owners manage test cases; public can read test cases on verified milestones
CREATE POLICY "Owners manage test cases" ON public.test_cases
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.projects p ON p.id = m.project_id
      WHERE m.id = test_cases.milestone_id AND p.owner_id = auth.uid()::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.projects p ON p.id = m.project_id
      WHERE m.id = test_cases.milestone_id AND p.owner_id = auth.uid()::text
    )
  );

CREATE POLICY "Public read verified test cases" ON public.test_cases
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.milestones m
      WHERE m.id = test_cases.milestone_id AND m.status = 'VERIFIED'
    )
  );

-- 6. Audit Events policies: append-only insert & read for project owners; public read for verified milestones
CREATE POLICY "Owners read and append audit events" ON public.audit_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = audit_events.project_id AND p.owner_id = auth.uid()::text
    )
  );

CREATE POLICY "Owners insert audit events" ON public.audit_events
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = audit_events.project_id AND p.owner_id = auth.uid()::text
    )
  );

CREATE POLICY "Public read verified audit events" ON public.audit_events
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.milestones m
      WHERE m.id = audit_events.milestone_id AND m.status = 'VERIFIED'
    )
  );