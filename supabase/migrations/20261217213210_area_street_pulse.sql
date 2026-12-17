-- Surface active public Street conversations without bypassing row-level security.
-- Counts include only visible replies and reactions from the last 48 hours.

create or replace function public.get_area_street_pulse(
  p_post_ids uuid[],
  p_limit integer default 3
)
returns table (
  post_id uuid,
  reply_count bigint,
  reaction_count bigint,
  last_activity_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 3), 1), 5);
begin
  if p_post_ids is null or cardinality(p_post_ids) = 0 then
    return;
  end if;

  if cardinality(p_post_ids) > 100 then
    raise exception 'Street pulse accepts at most 100 post IDs.';
  end if;

  return query
  with requested_posts as (
    select distinct p.id, p.created_at
    from public.posts p
    where p.id = any(p_post_ids)
      and p.community_id is null
      and p.community_hidden_at is null
  ),
  reply_stats as (
    select r.post_id, count(*)::bigint as reply_count, max(r.created_at) as last_reply_at
    from public.replies r
    join requested_posts p on p.id = r.post_id
    where r.created_at >= now() - interval '48 hours'
      and r.community_hidden_at is null
    group by r.post_id
  ),
  reaction_stats as (
    select r.post_id, count(*)::bigint as reaction_count, max(r.created_at) as last_reaction_at
    from public.post_reactions r
    join requested_posts p on p.id = r.post_id
    where r.created_at >= now() - interval '48 hours'
    group by r.post_id
  )
  select
    p.id,
    coalesce(rs.reply_count, 0),
    coalesce(xs.reaction_count, 0),
    greatest(
      coalesce(rs.last_reply_at, p.created_at),
      coalesce(xs.last_reaction_at, p.created_at)
    )
  from requested_posts p
  left join reply_stats rs on rs.post_id = p.id
  left join reaction_stats xs on xs.post_id = p.id
  where coalesce(rs.reply_count, 0) + coalesce(xs.reaction_count, 0) > 0
  order by
    coalesce(rs.reply_count, 0) desc,
    coalesce(xs.reaction_count, 0) desc,
    greatest(
      coalesce(rs.last_reply_at, p.created_at),
      coalesce(xs.last_reaction_at, p.created_at)
    ) desc
  limit v_limit;
end;
$function$;

revoke all on function public.get_area_street_pulse(uuid[], integer) from public, anon, authenticated;
grant execute on function public.get_area_street_pulse(uuid[], integer) to anon, authenticated;

comment on function public.get_area_street_pulse(uuid[], integer) is
  'Returns recent interaction counts for explicitly supplied public Street posts. SECURITY INVOKER preserves caller RLS.';
