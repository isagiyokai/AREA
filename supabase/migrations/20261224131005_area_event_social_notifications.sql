-- Event participation should create a two-way social loop:
-- hosts hear about real commitments; attendees hear about material changes.
alter table public.notifications
  add column if not exists event_id uuid references public.area_events(id) on delete cascade;

alter table public.notifications
  drop constraint if exists notifications_notification_type_check;
alter table public.notifications
  add constraint notifications_notification_type_check
  check (notification_type = any (array[
    'argument_invitation','argument_response','argument_escalation','escalation_response',
    'post_reply','quote_post','mention_post','mention_reply','direct_message',
    'community_case_opened','community_case_resolved','starter_introduction','chronicle_outcome',
    'grade_promotion','community_join_request','community_join_approved','community_join_rejected',
    'new_post','event_rsvp','event_update','event_cancelled'
  ]::text[]));

alter table public.notifications
  drop constraint if exists notifications_event_reference_check;
alter table public.notifications
  add constraint notifications_event_reference_check
  check (
    notification_type not in ('event_rsvp','event_update','event_cancelled')
    or event_id is not null
  );

create unique index if not exists notifications_one_event_rsvp_per_actor
  on public.notifications(recipient_id, actor_id, event_id, notification_type)
  where notification_type = 'event_rsvp';

create or replace function private.area_filter_notification_preferences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_enabled boolean := true;
begin
  select case
    when new.notification_type in ('post_reply','quote_post','mention_post','mention_reply','direct_message','new_post') then p.social_enabled
    when new.notification_type in ('argument_invitation','argument_response','argument_escalation','escalation_response') then p.arguments_enabled
    when new.notification_type in ('community_case_opened','community_case_resolved','community_join_request','community_join_approved','community_join_rejected') then p.community_enabled
    when new.notification_type = 'chronicle_outcome' then p.chronicle_enabled
    when new.notification_type = 'starter_introduction' then p.connections_enabled
    when new.notification_type in ('event_rsvp','event_update','event_cancelled') then
      case
        when exists (
          select 1 from public.area_events e
          where e.id = new.event_id and e.community_id is not null
        ) then p.community_enabled
        else p.social_enabled
      end
    else true
  end
  into v_enabled
  from (select 1) seed
  left join public.area_notification_preferences p on p.user_id = new.recipient_id;

  if not coalesce(v_enabled, true) then
    return null;
  end if;
  return new;
end;
$function$;

create or replace function private.notify_area_event_rsvp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_event record;
  v_username text;
begin
  if new.status <> 'going' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'going' then
      return new;
    end if;
  end if;

  select e.id, e.title, e.created_by, e.starts_at
  into v_event
  from public.area_events e
  where e.id = new.event_id;

  if not found
     or v_event.created_by is null
     or v_event.created_by = new.user_id
     or v_event.starts_at <= now() then
    return new;
  end if;

  select coalesce(p.username, 'A citizen')
  into v_username
  from public.profiles p
  where p.id = new.user_id;

  insert into public.notifications(
    recipient_id, actor_id, notification_type, message, event_id
  )
  values (
    v_event.created_by,
    new.user_id,
    'event_rsvp',
    left('@' || coalesce(v_username, 'citizen') || ' is going to ' || v_event.title, 240),
    v_event.id
  )
  on conflict (recipient_id, actor_id, event_id, notification_type)
    where notification_type = 'event_rsvp'
    do nothing;

  return new;
end;
$function$;

create or replace function private.notify_area_event_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_type text;
  v_message text;
begin
  if old.cancelled_at is null and new.cancelled_at is not null then
    v_type := 'event_cancelled';
    v_message := 'The host cancelled "' || new.title || '".';
  elsif
    (old.title, old.description, old.event_type, old.starts_at, old.ends_at, old.location_label)
      is distinct from
    (new.title, new.description, new.event_type, new.starts_at, new.ends_at, new.location_label)
  then
    v_type := 'event_update';
    v_message := 'The host updated "' || new.title || '". Check the gathering for the latest details.';
  else
    return new;
  end if;

  insert into public.notifications(
    recipient_id, actor_id, notification_type, message, event_id
  )
  select
    r.user_id,
    new.created_by,
    v_type,
    left(v_message, 240),
    new.id
  from public.area_event_rsvps r
  where r.event_id = new.id
    and r.user_id is distinct from new.created_by
    and r.status in ('going','interested');

  return new;
end;
$function$;

revoke all on function private.area_filter_notification_preferences() from public, anon, authenticated;
revoke all on function private.notify_area_event_rsvp() from public, anon, authenticated;
revoke all on function private.notify_area_event_changes() from public, anon, authenticated;

drop trigger if exists area_notify_event_rsvp on public.area_event_rsvps;
create trigger area_notify_event_rsvp
  after insert or update of status on public.area_event_rsvps
  for each row execute function private.notify_area_event_rsvp();

drop trigger if exists area_notify_event_changes on public.area_events;
create trigger area_notify_event_changes
  after update on public.area_events
  for each row execute function private.notify_area_event_changes();
