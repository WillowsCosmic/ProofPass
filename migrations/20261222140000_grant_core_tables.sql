-- Allow signed-in users to manage their own projects, milestones, and test cases
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.milestones TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.test_cases TO authenticated;

-- Allow public certificate page (/verify/[slug]) to read projects and verified milestones
GRANT SELECT ON TABLE public.projects TO anon;
GRANT SELECT ON TABLE public.milestones TO anon;

-- Ensure sequences can be used for inserts if any table uses serial/identity columns
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;