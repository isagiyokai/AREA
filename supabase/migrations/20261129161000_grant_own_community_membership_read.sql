-- Allow authenticated users to read only their own community membership rows.
-- The existing SELECT RLS policy remains the row-level boundary.
grant select on table public.area_community_members to authenticated;
