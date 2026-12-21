alter table public.area_chronicle_entries
  add column if not exists challenge_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'area_chronicle_entries_challenge_id_fkey'
      and conrelid = 'public.area_chronicle_entries'::regclass
  ) then
    alter table public.area_chronicle_entries
      add constraint area_chronicle_entries_challenge_id_fkey
      foreign key (challenge_id)
      references public.argument_challenges(id)
      on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'area_chronicle_entries_challenge_id_entry_type_check'
      and conrelid = 'public.area_chronicle_entries'::regclass
  ) then
    alter table public.area_chronicle_entries
      add constraint area_chronicle_entries_challenge_id_entry_type_check
      check (challenge_id is null or entry_type = 'outcome');
  end if;
end;
$$;

create unique index if not exists area_chronicle_entries_one_argument_outcome
  on public.area_chronicle_entries(challenge_id)
  where challenge_id is not null;

comment on column public.area_chronicle_entries.challenge_id is
  'Source Gbas Gbos challenge for a published outcome; nullable to preserve the Chronicle if a source challenge is deleted.';

create or replace function public.resolve_argument_challenge(
  p_challenge_id uuid,
  p_resolution text
)
returns public.argument_challenges
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_challenge public.argument_challenges;
  v_winner_id uuid;
  v_other_user_id uuid;
  v_chronicle_entry_id uuid;
  v_challenger_name text;
  v_challenged_name text;
  v_title text;
  v_body text;
begin
  if v_user_id is null then
    raise exception 'Sign in to close this exchange.';
  end if;
  if p_resolution is null or p_resolution not in ('conceded', 'walked_away') then
    raise exception 'Choose a valid resolution.';
  end if;
  select ac.* into v_challenge
  from public.argument_challenges ac
  where ac.id = p_challenge_id
  for update;
  if v_challenge.id is null
    or v_challenge.status not in ('pending', 'active')
    or v_user_id not in (v_challenge.challenger_id, v_challenge.challenged_id) then
    raise exception 'This exchange is no longer open to you.';
  end if;
  v_other_user_id := case
    when v_user_id = v_challenge.challenger_id then v_challenge.challenged_id
    else v_challenge.challenger_id
  end;
  if p_resolution = 'conceded' then
    v_winner_id := case
      when v_user_id = v_challenge.challenger_id then v_challenge.challenged_id
      else v_challenge.challenger_id
    end;
  else
    v_winner_id := null;
  end if;
  update public.argument_challenges ac
  set status = 'ended',
      ended_at = now(),
      ended_by = v_user_id,
      resolution = p_resolution,
      winner_id = v_winner_id
  where ac.id = p_challenge_id
  returning ac.* into v_challenge;
  select coalesce(nullif(trim(p.display_name), ''), nullif(trim(p.username), ''), 'AREA citizen')
  into v_challenger_name
  from public.profiles p where p.id = v_challenge.challenger_id;
  select coalesce(nullif(trim(p.display_name), ''), nullif(trim(p.username), ''), 'AREA citizen')
  into v_challenged_name
  from public.profiles p where p.id = v_challenge.challenged_id;
  if p_resolution = 'conceded' then
    v_title := 'Gbas Gbos: a point conceded';
    v_body := case
      when v_user_id = v_challenge.challenger_id then v_challenger_name || ' conceded the exchange. ' || v_challenged_name || ' takes the point.'
      else v_challenged_name || ' conceded the exchange. ' || v_challenger_name || ' takes the point.'
    end || ' The result is part of AREA''s public record.';
  else
    v_title := 'Gbas Gbos: the exchange ended';
    v_body := v_challenger_name || ' and ' || v_challenged_name || ' walked away. No winner was declared. The exchange remains part of AREA''s public record.';
  end if;
  insert into public.area_chronicle_entries (
    title, body, entry_type, status, created_by, published_at, challenge_id
  ) values (
    v_title, v_body, 'outcome', 'published', v_user_id, now(), v_challenge.id
  )
  returning id into v_chronicle_entry_id;
  if not exists (
    select 1 from public.area_notification_preferences np
    where np.user_id = v_other_user_id and np.arguments_enabled = false
  ) then
    insert into public.notifications (
      recipient_id, actor_id, notification_type, message,
      post_id, challenge_id, chronicle_entry_id
    ) values (
      v_other_user_id, v_user_id, 'chronicle_outcome',
      'A Gbas Gbos exchange you were part of has ended. Read the outcome in the Living Chronicle.',
      v_challenge.post_id, v_challenge.id, v_chronicle_entry_id
    );
  end if;
  return v_challenge;
end;
$function$;

revoke all on function public.resolve_argument_challenge(uuid, text) from public, anon;
grant execute on function public.resolve_argument_challenge(uuid, text) to authenticated;
