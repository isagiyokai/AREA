create or replace function public.get_area_discovery_recommendations(p_limit integer default 12)
returns table (
  citizen_id uuid,
  username text,
  display_name text,
  area_class text,
  bio text,
  mutual_connections integer,
  shared_communities integer,
  recent_activity integer,
  recommendation_reason text
)
language sql
stable
security definer
set search_path = ''
as $function$
  with me as (
    select (select auth.uid()) as user_id
  ),
  already_followed as (
    select f.followed_id
    from public.follows f, me
    where f.follower_id = me.user_id
  ),
  mutuals as (
    select f2.followed_id as candidate_id, count(distinct f1.followed_id)::integer as mutual_count
    from public.follows f1
    join public.follows f2 on f2.follower_id = f1.followed_id
    cross join me
    where f1.follower_id = me.user_id
      and f2.followed_id <> me.user_id
    group by f2.followed_id
  ),
  shared as (
    select cm2.user_id as candidate_id, count(distinct cm1.community_id)::integer as shared_count
    from public.area_community_members cm1
    join public.area_community_members cm2 on cm2.community_id = cm1.community_id
    cross join me
    where cm1.user_id = me.user_id
      and cm2.user_id <> me.user_id
      and not exists (
        select 1 from public.area_community_bans b
        where b.community_id = cm1.community_id
          and b.user_id in (me.user_id, cm2.user_id)
          and b.revoked_at is null
          and (b.expires_at is null or b.expires_at > now())
      )
    group by cm2.user_id
  ),
  activity as (
    select activity_rows.candidate_id, count(*)::integer as activity_count
    from (
      select p.author_id as candidate_id
      from public.posts p, me
      where p.author_id <> me.user_id
        and p.community_id is null
        and p.community_hidden_at is null
        and p.created_at >= now() - interval '14 days'
      union all
      select r.author_id as candidate_id
      from public.replies r
      join public.posts p on p.id = r.post_id
      cross join me
      where r.author_id <> me.user_id
        and r.community_hidden_at is null
        and p.community_id is null
        and p.community_hidden_at is null
        and r.created_at >= now() - interval '14 days'
    ) activity_rows
    group by activity_rows.candidate_id
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.display_name,
      p.area_class,
      p.bio,
      coalesce(m.mutual_count, 0) as mutual_count,
      coalesce(s.shared_count, 0) as shared_count,
      coalesce(a.activity_count, 0) as activity_count
    from public.profiles p
    cross join me
    left join mutuals m on m.candidate_id = p.id
    left join shared s on s.candidate_id = p.id
    left join activity a on a.candidate_id = p.id
    where me.user_id is not null
      and p.id <> me.user_id
      and not exists (select 1 from already_followed af where af.followed_id = p.id)
      and not exists (
        select 1 from public.user_blocks b
        where (b.user_id = me.user_id and b.blocked_user_id = p.id)
           or (b.user_id = p.id and b.blocked_user_id = me.user_id)
      )
      and (coalesce(m.mutual_count, 0) > 0
        or coalesce(s.shared_count, 0) > 0
        or coalesce(a.activity_count, 0) > 0)
  )
  select
    c.id,
    c.username,
    c.display_name,
    c.area_class,
    c.bio,
    c.mutual_count,
    c.shared_count,
    c.activity_count,
    concat_ws(' · ',
      case when c.mutual_count > 0 then c.mutual_count::text || ' mutual connection' || case when c.mutual_count = 1 then '' else 's' end end,
      case when c.shared_count > 0 then c.shared_count::text || ' shared communit' || case when c.shared_count = 1 then 'y' else 'ies' end end,
      case when c.activity_count > 0 then 'Active in the last 14 days' end
    ) as recommendation_reason
  from candidates c
  order by (c.mutual_count * 3 + c.shared_count * 4 + least(c.activity_count, 5)) desc,
           c.activity_count desc,
           c.username asc
  limit greatest(1, least(coalesce(p_limit, 12), 20));
$function$;

revoke all on function public.get_area_discovery_recommendations(integer) from public, anon;
grant execute on function public.get_area_discovery_recommendations(integer) to authenticated;
