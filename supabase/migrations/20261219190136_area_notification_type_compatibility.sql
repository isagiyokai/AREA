-- Preserve every historical notification type while adding followed-post awareness.
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
check (notification_type = any (array[
  'argument_invitation','argument_response','argument_escalation','escalation_response',
  'post_reply','quote_post','mention_post','mention_reply','direct_message',
  'community_case_opened','community_case_resolved','starter_introduction','chronicle_outcome',
  'grade_promotion','community_join_request','community_join_approved','community_join_rejected',
  'new_post'
]::text[]));

create or replace function private.area_filter_notification_preferences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare v_enabled boolean := true;
begin
  select case
    when new.notification_type in ('post_reply','quote_post','mention_post','mention_reply','direct_message','new_post') then p.social_enabled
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
revoke all on function private.area_filter_notification_preferences() from public, anon, authenticated;
