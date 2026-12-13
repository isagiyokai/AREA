-- Recovered from pg_stat_statements for remote migration 20261208220428.
-- This preserves the normal territory and community rules while allowing the
-- verified AREA admin to publish without territory membership.
drop policy if exists "Citizens create own posts" on public.posts;

create policy "Citizens create own posts"
on public.posts
for insert
to authenticated
with check (
  author_id = (select auth.uid())
  and not exists (
    select 1 from public.citizen_penances cp
    where cp.user_id = (select auth.uid()) and cp.ends_at > now()
  )
  and (
    public.is_area_admin()
    or not exists (select 1 from public.agbero_territories t where t.active = true)
    or exists (
      select 1 from public.agbero_memberships m
      where m.citizen_id = (select auth.uid()) and m.status = 'inside'
    )
    or exists (
      select 1 from public.agbero_territories t
      where t.owner_id = (select auth.uid()) and t.active = true
    )
  )
  and (
    community_id is null
    or exists (
      select 1 from public.area_community_members cm
      where cm.community_id = posts.community_id and cm.user_id = (select auth.uid())
    )
  )
);
