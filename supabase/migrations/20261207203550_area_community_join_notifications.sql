alter table public.notifications
  add column if not exists community_id uuid references public.area_communities(id) on delete set null,
  add column if not exists join_request_id uuid references public.area_community_join_requests(id) on delete set null;

create unique index if not exists notifications_community_join_event_unique
  on public.notifications(recipient_id, join_request_id, notification_type)
  where join_request_id is not null
    and notification_type in ('community_join_request','community_join_approved','community_join_rejected');

create or replace function private.area_filter_notification_preferences()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare v_enabled boolean := true;
begin
  select case
    when new.notification_type in ('post_reply','quote_post','mention_post','mention_reply','direct_message') then p.social_enabled
    when new.notification_type in ('argument_invitation','argument_response','argument_escalation','escalation_response') then p.arguments_enabled
    when new.notification_type in ('community_case_opened','community_case_resolved','community_join_request','community_join_approved','community_join_rejected') then p.community_enabled
    when new.notification_type = 'chronicle_outcome' then p.chronicle_enabled
    when new.notification_type = 'starter_introduction' then p.connections_enabled
    else true
  end into v_enabled
  from (select 1) seed
  left join public.area_notification_preferences p on p.user_id = new.recipient_id;
  if not coalesce(v_enabled, true) then return null; end if;
  return new;
end;
$function$;

create or replace function private.notify_area_community_join_request_created()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare v_name text; v_recipient record;
begin
  select c.name into v_name from public.area_communities c where c.id = new.community_id;
  for v_recipient in
    select cm.user_id from public.area_community_members cm
    where cm.community_id = new.community_id
      and cm.role in ('owner','moderator')
      and cm.user_id <> new.user_id
  loop
    insert into public.notifications(recipient_id,actor_id,notification_type,message,community_id,join_request_id)
    values(v_recipient.user_id,new.user_id,'community_join_request',
      'A citizen requested to join ' || coalesce(v_name,'your community') || '.',
      new.community_id,new.id)
    on conflict do nothing;
  end loop;
  return new;
end;
$function$;

create or replace function private.notify_area_community_join_request_status()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare v_name text; v_type text; v_message text;
begin
  if old.status <> 'pending' or new.status not in ('approved','rejected') then return new; end if;
  select c.name into v_name from public.area_communities c where c.id = new.community_id;
  if new.status = 'approved' then
    v_type := 'community_join_approved';
    v_message := 'Your request to join ' || coalesce(v_name,'the community') || ' was approved. Welcome in.';
  else
    v_type := 'community_join_rejected';
    v_message := 'Your request to join ' || coalesce(v_name,'the community') || ' was declined.';
  end if;
  insert into public.notifications(recipient_id,actor_id,notification_type,message,community_id,join_request_id)
  values(new.user_id,new.reviewed_by,v_type,v_message,new.community_id,new.id)
  on conflict do nothing;
  return new;
end;
$function$;

drop trigger if exists area_community_join_request_notify_created on public.area_community_join_requests;
create trigger area_community_join_request_notify_created
after insert on public.area_community_join_requests
for each row execute function private.notify_area_community_join_request_created();

drop trigger if exists area_community_join_request_notify_status on public.area_community_join_requests;
create trigger area_community_join_request_notify_status
after update of status on public.area_community_join_requests
for each row execute function private.notify_area_community_join_request_status();