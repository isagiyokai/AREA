create or replace function public.get_area_profile_relationship_context(p_profile_id uuid)
returns table (
  shared_connections integer,
  shared_communities integer,
  public_activity_14d integer,
  profile_follows_viewer boolean
)
language sql
stable
security definer
set search_path = ''
as $function$
  with viewer as (
    select (select auth.uid()) as user_id
  ),
  allowed as (
    select v.user_id
    from viewer v
    where v.user_id is not null
      and p_profile_id is not null
      and v.user_id <> p_profile_id
      and not exists (
        select 1 from public.user_blocks b
        where (b.user_id = v.user_id and b.blocked_user_id = p_profile_id)
           or (b.user_id = p_profile_id and b.blocked_user_id = v.user_id)
      )
  ),
  connections as (
    select count(distinct f1.followed_id)::integer as total
    from allowed a
    join public.follows f1 on f1.follower_id = a.user_id
    join public.follows f2 on f2.follower_id = p_profile_id
      and f2.followed_id = f1.followed_id
  ),
  communities as (
    select count(distinct cm1.community_id)::integer as total
    from allowed a
    join public.area_community_members cm1 on cm1.user_id = a.user_id
    join public.area_community_members cm2 on cm2.community_id = cm1.community_id
      and cm2.user_id = p_profile_id
    where not exists (
      select 1 from public.area_community_bans b
      where b.community_id = cm1.community_id
        and b.user_id in (a.user_id, p_profile_id)
        and b.revoked_at is null
        and (b.expires_at is null or b.expires_at > now())
    )
  ),
  activity as (
    select count(*)::integer as total
    from (
      select p.id
      from allowed a
      join public.posts p on p.author_id = p_profile_id
      where p.community_id is null
        and p.community_hidden_at is null
        and p.created_at >= now() - interval '14 days'
      union all
      select r.id
      from allowed a
      join public.replies r on r.author_id = p_profile_id
      join public.posts p on p.id = r.post_id
      where p.community_id is null
        and p.community_hidden_at is null
        and r.community_hidden_at is null
        and r.created_at >= now() - interval '14 days'
    ) recent_items
  )
  select
    coalesce((select c.total from connections c), 0),
    coalesce((select c.total from communities c), 0),
    coalesce((select a.total from activity a), 0),
    exists (
      select 1
      from allowed a
      join public.follows f on f.follower_id = p_profile_id and f.followed_id = a.user_id
    );
$function$;

revoke all on function public.get_area_profile_relationship_context(uuid) from public, anon;
grant execute on function public.get_area_profile_relationship_context(uuid) to authenticated;
