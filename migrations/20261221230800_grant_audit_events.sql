-- Grant append-only access to authenticated users for audit_events
GRANT SELECT, INSERT ON public.audit_events TO authenticated;

-- Ensure Row Level Security is enabled
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to read their own audit events
DROP POLICY IF EXISTS "Users can read own audit events" ON public.audit_events;
CREATE POLICY "Users can read own audit events"
  ON public.audit_events
  FOR SELECT
  TO authenticated
  USING (actor_id = auth.uid()::text);

-- Allow authenticated users to append audit events for their own actions
DROP POLICY IF EXISTS "Users can insert own audit events" ON public.audit_events;
CREATE POLICY "Users can insert own audit events"
  ON public.audit_events
  FOR INSERT
  TO authenticated
  WITH CHECK (actor_id = auth.uid()::text);