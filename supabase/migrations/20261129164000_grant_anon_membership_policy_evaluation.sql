-- Public feed RLS policies reference community membership rows to protect private content.
-- Anonymous callers need table-level SELECT for policy evaluation, but receive no rows:
-- the only membership SELECT policy is restricted to authenticated users and auth.uid().
grant select on public.area_community_members to anon;
