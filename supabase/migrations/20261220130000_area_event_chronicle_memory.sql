-- Public gatherings become shared memory only after they have happened and citizens showed intent to attend.
alter table public.area_chronicle_entries
  add column if not exists event_id uuid references public.area_events(id) on delete set null;

alter table public.area_chronicle_entries
  drop constraint if exists area_chronicle_entries_entry_type_check;
alter table public.area_chronicle_entries
  add constraint area_chronicle_entries_entry_type_check
  check (entry_type = any (array['chapter','clue','decision','outcome','event']::text[]));

create unique index if not exists area_chronicle_entries_one_event_recap
  on public.area_chronicle_entries(event_id)
  where event_id is not null;

create or replace function public.publish_area_event_chronicle(
  p_event_id uuid,
  p_recap text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_event public.area_events;
  v_going_count integer := 0;
  v_entry_id uuid;
  v_recap text := btrim(coalesce(p_recap,''));
begin
  if v_user is null then
    raise exception 'Sign in to record a gathering.';
  end if;
  if char_length(v_recap) < 20 or char_length(v_recap) > 1200 then
    raise exception 'A Chronicle recap must be 20–1,200 characters.';
  end if;

  select * into v_event
  from public.area_events e
  where e.id = p_event_id
    and e.created_by = v_user
    and e.community_id is null
    and e.cancelled_at is null
  for update;

  if v_event.id is null then
    raise exception 'Only the host can record a public gathering.';
  end if;
  if coalesce(v_event.ends_at, v_event.starts_at + interval '3 hours') > now() then
    raise exception 'The gathering must have ended before it can enter the Chronicle.';
  end if;

  select count(*)::integer into v_going_count
  from public.area_event_rsvps r
  where r.event_id = p_event_id and r.status = 'going';
  if v_going_count < 2 then
    raise exception 'At least two citizens must have RSVP’d going before a gathering can enter the Chronicle.';
  end if;

  insert into public.area_chronicle_entries(
    title,body,entry_type,status,event_id,created_by,published_at
  ) values (
    'A gathering: ' || left(v_event.title, 105),
    v_recap,
    'event',
    'published',
    p_event_id,
    v_user,
    now()
  )
  returning id into v_entry_id;

  return v_entry_id;
exception when unique_violation then
  raise exception 'This gathering has already been recorded in the Living Chronicle.';
end;
$function$;

revoke all on function public.publish_area_event_chronicle(uuid,text) from public, anon;
grant execute on function public.publish_area_event_chronicle(uuid,text) to authenticated;
