-- Keep the AC transaction ledger inaccessible to client roles even if
-- a future grant or schema exposure is introduced. Server-side financial
-- operations continue through the existing service_role and database-owner
-- paths; do not FORCE RLS because those trusted paths must remain operational.
ALTER TABLE private.ac_ledger ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.ac_ledger FROM PUBLIC, anon, authenticated;

CREATE POLICY "AC ledger is server managed only"
ON private.ac_ledger
FOR ALL
TO public
USING (false)
WITH CHECK (false);
