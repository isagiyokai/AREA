-- The inviter should hear when someone actually takes the seat they offered.
alter table public.notifications
  drop constraint if exists notifications_notification_type_check;
alter table public.notifications
  add constraint notifications_notification_type_check
  check (notification_type = any (array[
    'argument_invitation','argument_response','argument_escalation','escalation_response',
    'post_reply','quote_post','mention_post','mention_reply','direct_message',
    'community_case_opened','community_case_resolved','starter_introduction','chronicle_outcome',
    'grade_promotion','community_join_request','community_join_approved','community_join_rejected',
    'community_invite_accepted','new_post','event_rsvp','event_update','event_cancelled'
  ]::text[]));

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

create or replace function public.redeem_area_community_invite(p_invite_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_community uuid;
  v_community_name text;
  v_inviter uuid;
  v_invite_id uuid;
  v_expires timestamptz;
  v_max integer;
  v_uses integer;
  v_revoked timestamptz;
  v_username text;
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
  select i.id, i.community_id, i.expires_at, i.max_uses, i.uses_count, i.revoked_at, i.created_by, c.name
  into v_invite_id, v_community, v_expires, v_max, v_uses, v_revoked, v_inviter, v_community_name
  from public.area_community_invites i
  join public.area_communities c on c.id = i.community_id
  where i.token_hash = encode(
    extensions.digest(convert_to(p_invite_token, 'UTF8'), 'sha256'), 'hex'
  )
  for update of i;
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

  if v_inviter is not null and v_inviter <> v_user then
    select coalesce(p.username, 'A citizen')
    into v_username
    from public.profiles p
    where p.id = v_user;

    insert into public.notifications(
      recipient_id, actor_id, notification_type, message, community_id
    )
    values (
      v_inviter,
      v_user,
      'community_invite_accepted',
      left('@' || coalesce(v_username, 'citizen') || ' accepted your invitation to ' || v_community_name, 240),
      v_community
    );
  end if;

  return v_community;
end;
$function$;
