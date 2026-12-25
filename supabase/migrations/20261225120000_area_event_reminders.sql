-- Hourly, idempotent reminders for citizens who explicitly RSVP "going".
-- Supabase Cron is backed by pg_cron; this is database-native and requires no paid scheduler.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

alter table public.notifications
  drop constraint if exists notifications_notification_type_check;
alter table public.notifications
  add constraint notifications_notification_type_check
  check (notification_type = any (array[
    'argument_invitation','argument_response','argument_escalation','escalation_response',
    'post_reply','quote_post','mention_post','mention_reply','direct_message',
    'community_case_opened','community_case_resolved','starter_introduction','chronicle_outcome',
    'grade_promotion','community_join_request','community_join_approved','community_join_rejected',
    'community_invite_accepted','new_post','event_rsvp','event_update','event_cancelled','event_reminder'
  ]::text[]));

alter table public.notifications
  drop constraint if exists notifications_event_reference_check;
alter table public.notifications
  add constraint notifications_event_reference_check
  check (
    notification_type not in ('event_rsvp','event_update','event_cancelled','event_reminder')
    or event_id is not null
  );

create unique index if not exists notifications_one_event_reminder_per_recipient
  on public.notifications(recipient_id,event_id,notification_type)
  where notification_type='event_reminder';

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
    when new.notification_type in ('community_case_opened','community_case_resolved','community_join_request','community_join_approved','community_join_rejected','community_invite_accepted') then p.community_enabled
    when new.notification_type = 'chronicle_outcome' then p.chronicle_enabled
    when new.notification_type = 'starter_introduction' then p.connections_enabled
    when new.notification_type in ('event_rsvp','event_update','event_cancelled','event_reminder') then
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

create or replace function private.queue_area_event_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_inserted integer := 0;
begin
  insert into public.notifications(
    recipient_id, actor_id, notification_type, message, event_id
  )
  select
    r.user_id,
    null,
    'event_reminder',
    left('Your RSVP: "' || e.title || '" starts within 24 hours.', 240),
    e.id
  from public.area_events e
  join public.area_event_rsvps r on r.event_id = e.id
  where e.cancelled_at is null
    and e.starts_at > now()
    and e.starts_at <= now() + interval '24 hours'
    and r.status = 'going'
    and r.user_id <> e.created_by
  on conflict (recipient_id,event_id,notification_type)
    where notification_type='event_reminder'
    do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$function$;

revoke all on function private.queue_area_event_reminders() from public, anon, authenticated;

do $schedule$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job where jobname='area-event-reminders-hourly'
  loop
    perform cron.unschedule(v_job_id);
  end loop;
  perform cron.schedule(
    'area-event-reminders-hourly',
    '0 * * * *',
    'select private.queue_area_event_reminders();'
  );
end;
$schedule$;
