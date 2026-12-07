create table if not exists public.area_notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  social_enabled boolean not null default true,
  arguments_enabled boolean not null default true,
  community_enabled boolean not null default true,
  chronicle_enabled boolean not null default true,
  connections_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.area_notification_preferences enable row level security;
revoke all on public.area_notification_preferences from public, anon, authenticated;
grant select, insert, update on public.area_notification_preferences to authenticated;

drop policy if exists "Citizens read own notification preferences" on public.area_notification_preferences;
create policy "Citizens read own notification preferences"
  on public.area_notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Citizens create own notification preferences" on public.area_notification_preferences;
create policy "Citizens create own notification preferences"
  on public.area_notification_preferences for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Citizens update own notification preferences" on public.area_notification_preferences;
create policy "Citizens update own notification preferences"
  on public.area_notification_preferences for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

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
    when new.notification_type in ('post_reply','quote_post','mention_post','mention_reply','direct_message') then p.social_enabled
    when new.notification_type in ('argument_invitation','argument_response','argument_escalation','escalation_response') then p.arguments_enabled
    when new.notification_type in ('community_case_opened','community_case_resolved') then p.community_enabled
    when new.notification_type = 'chronicle_outcome' then p.chronicle_enabled
    when new.notification_type = 'starter_introduction' then p.connections_enabled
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

revoke all on function private.area_filter_notification_preferences() from public, anon, authenticated;
drop trigger if exists area_filter_notification_preferences on public.notifications;
create trigger area_filter_notification_preferences
  before insert on public.notifications
  for each row execute function private.area_filter_notification_preferences();
