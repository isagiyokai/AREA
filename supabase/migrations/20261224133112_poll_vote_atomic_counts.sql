-- Voting is one authenticated operation: identity is server-derived, the chosen option
-- is the only mutable vote field, and the caller receives the authoritative totals.
revoke update on table public.poll_votes from authenticated;
grant update (option_id) on table public.poll_votes to authenticated;

create or replace function public.cast_area_poll_vote(
  p_poll_id uuid,
  p_option_id uuid
)
returns table(
  option_id uuid,
  vote_count bigint,
  total_votes bigint,
  mine uuid
)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_ends_at timestamptz;
begin
  if v_user is null then
    raise exception 'Sign in to vote.';
  end if;

  select pp.ends_at
  into v_ends_at
  from public.post_polls pp
  where pp.id = p_poll_id;

  if not found then
    raise exception 'This poll is unavailable.';
  end if;
  if v_ends_at is not null and v_ends_at <= now() then
    raise exception 'This poll has closed.';
  end if;

  insert into public.poll_votes(poll_id, option_id, user_id)
  values (p_poll_id, p_option_id, v_user)
  on conflict (poll_id, user_id)
  do update set option_id = excluded.option_id;

  return query
  select
    o.id,
    count(v.user_id)::bigint,
    (select count(*)::bigint from public.poll_votes all_votes where all_votes.poll_id = p_poll_id),
    (select mine.option_id from public.poll_votes mine where mine.poll_id = p_poll_id and mine.user_id = v_user)
  from public.poll_options o
  left join public.poll_votes v
    on v.poll_id = p_poll_id and v.option_id = o.id
  where o.poll_id = p_poll_id
  group by o.id, o.position
  order by o.position;
end;
$function$;

revoke all on function public.cast_area_poll_vote(uuid, uuid) from public, anon;
grant execute on function public.cast_area_poll_vote(uuid, uuid) to authenticated;
