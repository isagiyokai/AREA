-- A territory owner is already part of the street. They cannot enter their own
-- territory as a member (that would make the owner subject to their own tolls),
-- so ownership must satisfy the street-presence gate for social participation.
-- This does not bypass entry-tier checks, active penance, community membership,
-- invite/approval rules, or the existing message rate limit.

create or replace function private.area_citizen_has_street_access(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_user is not null and (
    not exists (
      select 1 from public.agbero_territories t where t.active = true
    )
    or exists (
      select 1 from public.agbero_memberships m
      where m.citizen_id = p_user and m.status = 'inside'
    )
    or exists (
      select 1 from public.agbero_territories t
      where t.owner_id = p_user and t.active = true
    )
  );
$function$;

revoke all on function private.area_citizen_has_street_access(uuid) from public, anon, authenticated;

create or replace function private.area_guard_society_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or new.sender_id is distinct from v_user then
    raise exception 'Sign in to join the society conversation.';
  end if;
  if char_length(btrim(coalesce(new.body,''))) not between 1 and 1500 then
    raise exception 'Messages must be between 1 and 1,500 characters.';
  end if;
  if exists (
    select 1 from public.citizen_penances cp
    where cp.user_id = v_user and cp.ends_at > now()
  ) then
    raise exception 'You cannot send messages while serving an active penance.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user and p.area_entry_tier is not null
  ) then
    raise exception 'Complete your AREA entry before joining the society conversation.';
  end if;
  if not private.area_citizen_has_street_access(v_user) then
    raise exception 'Enter an active territory before participating in the street.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if (
    select count(*) from public.area_society_chat_messages m
    where m.sender_id = v_user and m.created_at > now() - interval '15 seconds'
  ) >= 5 then
    raise exception 'Slow down a little before sending another message.';
  end if;
  return new;
end;
$function$;

revoke all on function private.area_guard_society_chat_message() from public, anon, authenticated;

create or replace function public.create_area_community(
  p_name text,
  p_slug text,
  p_description text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_community_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_description text := btrim(coalesce(p_description, ''));
begin
  if v_user is null then raise exception 'Sign in to create a community.'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user and p.area_entry_tier is not null
  ) then
    raise exception 'Complete your AREA entry before creating a community.';
  end if;
  if exists (
    select 1 from public.citizen_penances cp
    where cp.user_id = v_user and cp.ends_at > now()
  ) then
    raise exception 'You cannot create a community while serving an active penance.';
  end if;
  if not private.area_citizen_has_street_access(v_user) then
    raise exception 'Enter an active territory before participating in the street.';
  end if;
  if char_length(v_name) < 3 or char_length(v_name) > 48 then
    raise exception 'Community name must be 3–48 characters.';
  end if;
  if char_length(v_slug) < 3 or char_length(v_slug) > 48
     or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Use a 3–48 character URL name with lowercase letters, numbers and single hyphens.';
  end if;
  if char_length(v_description) > 280 then
    raise exception 'Description must be 280 characters or fewer.';
  end if;
  insert into public.area_communities(name, slug, description, created_by)
  values (v_name, v_slug, v_description, v_user)
  returning id into v_community_id;
  insert into public.area_community_members(community_id, user_id, role)
  values (v_community_id, v_user, 'owner');
  return v_community_id;
end;
$function$;

create or replace function public.join_area_community(p_community_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_mode text;
begin
  if v_user is null then raise exception 'Sign in to join a community.'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user and p.area_entry_tier is not null
  ) then
    raise exception 'Complete your AREA entry before joining communities.';
  end if;
  if exists (
    select 1 from public.citizen_penances cp
    where cp.user_id = v_user and cp.ends_at > now()
  ) then
    raise exception 'You cannot join a community while serving an active penance.';
  end if;
  if not private.area_citizen_has_street_access(v_user) then
    raise exception 'Enter an active territory before participating in the street.';
  end if;
  select c.access_mode into v_mode
  from public.area_communities c
  where c.id = p_community_id
  for update;
  if v_mode is null then raise exception 'Community not found.'; end if;
  if v_mode = 'approval' then
    raise exception 'This community requires approval. Send a join request instead.';
  end if;
  if v_mode = 'invite_only' then
    raise exception 'This community is invite-only. Use an invitation link.';
  end if;
  if exists (
    select 1 from public.area_community_bans b
    where b.community_id = p_community_id and b.user_id = v_user
      and b.revoked_at is null and (b.expires_at is null or b.expires_at > now())
  ) then
    raise exception 'You are currently banned from this community.';
  end if;
  insert into public.area_community_members(community_id, user_id, role)
  values (p_community_id, v_user, 'member')
  on conflict (community_id, user_id) do nothing;
  return true;
end;
$function$;

create or replace function public.redeem_area_community_invite(p_invite_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_community uuid;
  v_invite_id uuid;
  v_expires timestamptz;
  v_max integer;
  v_uses integer;
  v_revoked timestamptz;
begin
  if v_user is null then raise exception 'Sign in to use an invitation.'; end if;
  if p_invite_token is null or char_length(p_invite_token) <> 48
     or p_invite_token !~ '^[a-f0-9]{48}$' then
    raise exception 'This invitation link is invalid.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user and p.area_entry_tier is not null
  ) then
    raise exception 'Complete your AREA entry before joining communities.';
  end if;
  if exists (
    select 1 from public.citizen_penances cp
    where cp.user_id = v_user and cp.ends_at > now()
  ) then
    raise exception 'You cannot join a community while serving an active penance.';
  end if;
  if not private.area_citizen_has_street_access(v_user) then
    raise exception 'Enter an active territory before participating in the street.';
  end if;
  select i.id, i.community_id, i.expires_at, i.max_uses, i.uses_count, i.revoked_at
  into v_invite_id, v_community, v_expires, v_max, v_uses, v_revoked
  from public.area_community_invites i
  where i.token_hash = encode(
    extensions.digest(convert_to(p_invite_token, 'UTF8'), 'sha256'), 'hex'
  )
  for update;
  if v_invite_id is null then raise exception 'This invitation link is invalid.'; end if;
  if v_revoked is not null then raise exception 'This invitation has been revoked.'; end if;
  if v_expires <= now() then raise exception 'This invitation has expired.'; end if;
  if v_uses >= v_max then raise exception 'This invitation has reached its use limit.'; end if;
  if exists (
    select 1 from public.area_community_members cm
    where cm.community_id = v_community and cm.user_id = v_user
  ) then
    raise exception 'You are already a member of this community.';
  end if;
  if exists (
    select 1 from public.area_community_bans b
    where b.community_id = v_community and b.user_id = v_user
      and b.revoked_at is null and (b.expires_at is null or b.expires_at > now())
  ) then
    raise exception 'You are currently banned from this community.';
  end if;
  insert into public.area_community_members(community_id, user_id, role)
  values (v_community, v_user, 'member');
  update public.area_community_invites
  set uses_count = uses_count + 1
  where id = v_invite_id and uses_count < v_max
    and revoked_at is null and expires_at > now();
  if not found then raise exception 'This invitation is no longer available.'; end if;
  return v_community;
end;
$function$;

create or replace function public.request_area_community_join(
  p_community_id uuid,
  p_message text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_mode text;
  v_request uuid;
  v_message text := btrim(coalesce(p_message, ''));
begin
  if v_user is null then raise exception 'Sign in to request access.'; end if;
  if char_length(v_message) > 500 then
    raise exception 'Request note must be 500 characters or fewer.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user and p.area_entry_tier is not null
  ) then
    raise exception 'Complete your AREA entry before joining communities.';
  end if;
  if exists (
    select 1 from public.citizen_penances cp
    where cp.user_id = v_user and cp.ends_at > now()
  ) then
    raise exception 'You cannot join a community while serving an active penance.';
  end if;
  if not private.area_citizen_has_street_access(v_user) then
    raise exception 'Enter an active territory before participating in the street.';
  end if;
  select c.access_mode into v_mode
  from public.area_communities c
  where c.id = p_community_id
  for update;
  if v_mode is null then raise exception 'Community not found.'; end if;
  if v_mode <> 'approval' then
    raise exception 'This community is not accepting join requests.';
  end if;
  if exists (
    select 1 from public.area_community_bans b
    where b.community_id = p_community_id and b.user_id = v_user
      and b.revoked_at is null and (b.expires_at is null or b.expires_at > now())
  ) then
    raise exception 'You are currently banned from this community.';
  end if;
  if exists (
    select 1 from public.area_community_members cm
    where cm.community_id = p_community_id and cm.user_id = v_user
  ) then
    raise exception 'You are already a member.';
  end if;
  insert into public.area_community_join_requests(community_id, user_id, message)
  values (p_community_id, v_user, v_message)
  returning id into v_request;
  return v_request;
exception when unique_violation then
  raise exception 'You already have a pending request for this community.';
end;
$function$;

drop trigger if exists area_guard_society_chat_message on public.area_society_chat_messages;
create trigger area_guard_society_chat_message
before insert on public.area_society_chat_messages
for each row execute function private.area_guard_society_chat_message();
