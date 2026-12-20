-- AREA web push subscriptions, server dispatch, and open hangout invitations.
create extension if not exists pg_net with schema extensions;

create table if not exists private.area_push_config (
  id boolean primary key default true check (id),
  webhook_secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  vapid_keys jsonb,
  updated_at timestamptz not null default now()
);
insert into private.area_push_config (id) values (true) on conflict (id) do nothing;

create table if not exists private.area_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists area_push_subscriptions_user_idx on private.area_push_subscriptions(user_id);

alter table private.area_push_config enable row level security;
alter table private.area_push_subscriptions enable row level security;
revoke all on table private.area_push_config from public, anon, authenticated;
revoke all on table private.area_push_subscriptions from public, anon, authenticated;
grant all on table private.area_push_config to service_role;
grant all on table private.area_push_subscriptions to service_role;

create or replace function public.area_push_get_config()
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  select jsonb_build_object('webhook_secret', c.webhook_secret, 'vapid_keys', c.vapid_keys)
  from private.area_push_config c where c.id = true;
$function$;

create or replace function public.area_push_save_vapid_keys(p_keys jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare v_keys jsonb;
begin
  if jsonb_typeof(p_keys) <> 'object' or not (p_keys ? 'privateKey') or not (p_keys ? 'publicKey') then
    raise exception 'Invalid VAPID key pair.';
  end if;
  update private.area_push_config
  set vapid_keys = coalesce(vapid_keys, p_keys), updated_at = now()
  where id = true
  returning vapid_keys into v_keys;
  return v_keys;
end;
$function$;

create or replace function public.area_push_upsert_subscription(p_user_id uuid, p_endpoint text, p_subscription jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_user_id is null or p_endpoint not like 'https://%' or jsonb_typeof(p_subscription) <> 'object' then
    raise exception 'Invalid push subscription.';
  end if;
  insert into private.area_push_subscriptions(user_id, endpoint, subscription)
  values (p_user_id, p_endpoint, p_subscription)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        subscription = excluded.subscription,
        updated_at = now();
end;
$function$;

create or replace function public.area_push_delete_subscription(p_user_id uuid, p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $function$
  delete from private.area_push_subscriptions
  where user_id = p_user_id and endpoint = p_endpoint;
$function$;

create or replace function public.area_push_get_subscriptions(p_user_id uuid)
returns table(endpoint text, subscription jsonb)
language sql
security definer
set search_path = ''
as $function$
  select s.endpoint, s.subscription
  from private.area_push_subscriptions s
  where s.user_id = p_user_id;
$function$;

create or replace function public.area_push_remove_endpoint(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $function$
  delete from private.area_push_subscriptions where endpoint = p_endpoint;
$function$;

revoke all on function public.area_push_get_config() from public, anon, authenticated;
revoke all on function public.area_push_save_vapid_keys(jsonb) from public, anon, authenticated;
revoke all on function public.area_push_upsert_subscription(uuid,text,jsonb) from public, anon, authenticated;
revoke all on function public.area_push_delete_subscription(uuid,text) from public, anon, authenticated;
revoke all on function public.area_push_get_subscriptions(uuid) from public, anon, authenticated;
revoke all on function public.area_push_remove_endpoint(text) from public, anon, authenticated;
grant execute on function public.area_push_get_config() to service_role;
grant execute on function public.area_push_save_vapid_keys(jsonb) to service_role;
grant execute on function public.area_push_upsert_subscription(uuid,text,jsonb) to service_role;
grant execute on function public.area_push_delete_subscription(uuid,text) to service_role;
grant execute on function public.area_push_get_subscriptions(uuid) to service_role;
grant execute on function public.area_push_remove_endpoint(text) to service_role;

create or replace function private.dispatch_area_web_push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare v_secret text;
begin
  select c.webhook_secret into v_secret
  from private.area_push_config c where c.id = true;
  if v_secret is null then return new; end if;
  perform net.http_post(
    url := 'https://bxztezwmxjsxxmxqiaxn.supabase.co/functions/v1/area-web-push',
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-area-push-hook', v_secret
    ),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  raise warning 'AREA push dispatch enqueue failed: %', SQLERRM;
  return new;
end;
$function$;
revoke all on function private.dispatch_area_web_push_notification() from public, anon, authenticated;

drop trigger if exists area_web_push_notification_insert on public.notifications;
create trigger area_web_push_notification_insert
after insert on public.notifications
for each row execute function private.dispatch_area_web_push_notification();

alter table public.area_events drop constraint if exists area_events_event_type_check;
alter table public.area_events add constraint area_events_event_type_check
check (event_type = any (array['community','watch_party','meetup','hangout','online','campus','other']::text[]));

create or replace function public.create_area_event(
  p_title text,
  p_description text,
  p_event_type text,
  p_starts_at timestamptz,
  p_ends_at timestamptz default null,
  p_location_label text default '',
  p_community_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_title text := btrim(coalesce(p_title,''));
  v_type text := coalesce(p_event_type,'community');
begin
  if v_user is null then raise exception 'Sign in to create an event.'; end if;
  if not exists(select 1 from public.profiles p where p.id=v_user and p.area_entry_tier is not null) then raise exception 'Complete your AREA entry before creating an event.'; end if;
  if exists(select 1 from public.citizen_penances cp where cp.user_id=v_user and cp.ends_at>now()) then raise exception 'You cannot create an event while serving an active penance.'; end if;
  if exists(select 1 from public.agbero_territories t where t.active=true) and not exists(select 1 from public.agbero_memberships m where m.citizen_id=v_user and m.status='inside') then raise exception 'Enter an active territory before participating in the street.'; end if;
  if char_length(v_title)<4 or char_length(v_title)>80 then raise exception 'Event title must be 4–80 characters.'; end if;
  if char_length(coalesce(p_description,''))>1200 then raise exception 'Event description must be 1,200 characters or fewer.'; end if;
  if v_type not in ('community','watch_party','meetup','hangout','online','campus','other') then raise exception 'Choose a valid event type.'; end if;
  if p_starts_at is null or p_starts_at<=now() then raise exception 'Choose a future start time.'; end if;
  if p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'Event end must be after its start.'; end if;
  if char_length(coalesce(p_location_label,''))>160 then raise exception 'Location or meeting link label is too long.'; end if;
  if p_community_id is not null and not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user) then raise exception 'Join the community before creating its event.'; end if;
  insert into public.area_events(title,description,event_type,starts_at,ends_at,location_label,community_id,created_by)
  values(v_title,btrim(coalesce(p_description,'')),v_type,p_starts_at,p_ends_at,btrim(coalesce(p_location_label,'')),p_community_id,v_user)
  returning id into v_id;
  return v_id;
end;
$function$;

revoke all on function public.create_area_event(text,text,text,timestamptz,timestamptz,text,uuid) from public, anon;
grant execute on function public.create_area_event(text,text,text,timestamptz,timestamptz,text,uuid) to authenticated;
 
-- The answers create weak affinities, not a one-answer/one-ability personality test.
create or replace function public.complete_area_awakening(p_survey jsonb, p_reflection_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_awakening private.area_entry_awakening;
  v_survey jsonb := coalesce(p_survey, '{}'::jsonb);
  v_reflection_key text;
  v_iron numeric := 4;
  v_pattern numeric := 4;
  v_human numeric := 4;
  v_adapt numeric := 4;
  v_total numeric;
  v_draw numeric;
  v_key text;
  v_name text;
  v_description text;
begin
  if v_user is null then raise exception 'Sign in to complete your entry.'; end if;
  if jsonb_typeof(v_survey) <> 'object' or (v_survey - 'q1' - 'q2' - 'q3') <> '{}'::jsonb then
    raise exception 'The instinct check contains an unknown answer.';
  end if;
  if v_survey ? 'q1' and coalesce(v_survey->>'q1','') not in ('move','observe','pattern') then raise exception 'Invalid answer for instinct question one.'; end if;
  if v_survey ? 'q2' and coalesce(v_survey->>'q2','') not in ('lead','connect','route') then raise exception 'Invalid answer for instinct question two.'; end if;
  if v_survey ? 'q3' and coalesce(v_survey->>'q3','') not in ('protect','understand','rebuild') then raise exception 'Invalid answer for instinct question three.'; end if;
  if p_reflection_key is not null and p_reflection_key not in ('will','knowledge','people','change') then raise exception 'Invalid reflection choice.'; end if;
  if not exists(select 1 from public.profiles p where p.id=v_user) then raise exception 'Citizen profile not found.'; end if;

  select * into v_awakening from private.area_entry_awakening where user_id=v_user;
  if v_awakening.user_id is not null then
    return jsonb_build_object('ability_key',v_awakening.ability_key,'ability_name',v_awakening.ability_name,'ability_description',v_awakening.ability_description,'created_at',v_awakening.created_at);
  end if;

  -- Every ability starts with equal weight. Each optional answer adds only a small hidden nudge.
  -- The reflection is deliberately cross-mapped; no answer guarantees its apparent theme.
  if v_survey ? 'q1' then
    case v_survey->>'q1'
      when 'move' then v_adapt := v_adapt + 1;
      when 'observe' then v_human := v_human + 1;
      when 'pattern' then v_iron := v_iron + 1;
    end case;
  end if;
  if v_survey ? 'q2' then
    case v_survey->>'q2'
      when 'lead' then v_human := v_human + 1;
      when 'connect' then v_pattern := v_pattern + 1;
      when 'route' then v_adapt := v_adapt + 1;
    end case;
  end if;
  if v_survey ? 'q3' then
    case v_survey->>'q3'
      when 'protect' then v_iron := v_iron + 1;
      when 'understand' then v_adapt := v_adapt + 1;
      when 'rebuild' then v_human := v_human + 1;
    end case;
  end if;

  v_reflection_key := p_reflection_key;
  if v_reflection_key is null then
    v_reflection_key := (array['will','knowledge','people','change'])[floor(random()*4)::integer+1];
  end if;
  case v_reflection_key
    when 'will' then v_pattern := v_pattern + 1;
    when 'knowledge' then v_human := v_human + 1;
    when 'people' then v_adapt := v_adapt + 1;
    when 'change' then v_iron := v_iron + 1;
  end case;

  v_total := v_iron + v_pattern + v_human + v_adapt;
  v_draw := random() * v_total;
  if v_draw < v_iron then
    v_key := 'iron_will'; v_name := 'Iron Will';
    v_description := 'Pressure does not easily move you. Your strength is persistence when the easy route disappears.';
  elsif v_draw < v_iron + v_pattern then
    v_key := 'pattern_sight'; v_name := 'Pattern Sight';
    v_description := 'You notice connections others overlook. Your strength is understanding what is really happening.';
  elsif v_draw < v_iron + v_pattern + v_human then
    v_key := 'human_thread'; v_name := 'Human Thread';
    v_description := 'You recognise the value of people and trust. Your strength grows through meaningful connection.';
  else
    v_key := 'adaptation'; v_name := 'Adaptation';
    v_description := 'You can change shape without losing yourself. Your strength is finding another way forward.';
  end if;

  insert into private.area_entry_awakening(user_id,survey_answers,reflection_key,ability_key,ability_name,ability_description)
  values(v_user,v_survey,v_reflection_key,v_key,v_name,v_description)
  on conflict(user_id) do nothing
  returning * into v_awakening;

  if v_awakening.user_id is null then
    select * into v_awakening from private.area_entry_awakening where user_id=v_user;
  end if;

  return jsonb_build_object('ability_key',v_awakening.ability_key,'ability_name',v_awakening.ability_name,'ability_description',v_awakening.ability_description,'created_at',v_awakening.created_at);
end;
$function$;
revoke all on function public.complete_area_awakening(jsonb,text) from public, anon;
grant execute on function public.complete_area_awakening(jsonb,text) to authenticated;
