-- Community-scoped bans with expiry, audit history and database-enforced join checks.
create table public.area_community_bans (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.area_communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  banned_by uuid not null references public.profiles(id) on delete restrict,
  reason text not null,
  banned_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id) on delete set null,
  constraint area_community_bans_reason_length check (char_length(reason) between 3 and 500),
  constraint area_community_bans_expiry_after_issue check (expires_at is null or expires_at > banned_at)
);
create index area_community_bans_active_lookup
  on public.area_community_bans(community_id, user_id, expires_at)
  where revoked_at is null;
alter table public.area_community_bans enable row level security;
revoke all on table public.area_community_bans from public, anon, authenticated;

create or replace function public.join_area_community(p_community_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare v_user uuid:=auth.uid(); v_community_id uuid;
begin
 if v_user is null then raise exception 'Sign in to join a community.'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_user and p.area_entry_tier is not null) then raise exception 'Complete your AREA entry before joining communities.'; end if;
 if exists(select 1 from public.citizen_penances cp where cp.user_id=v_user and cp.ends_at>now()) then raise exception 'You cannot join a community while serving an active penance.'; end if;
 if exists(select 1 from public.agbero_territories t where t.active=true)
    and not exists(select 1 from public.agbero_memberships m where m.citizen_id=v_user and m.status='inside') then
   raise exception 'Enter an active territory before participating in the street.';
 end if;
 select c.id into v_community_id from public.area_communities c where c.id=p_community_id for update;
 if v_community_id is null then raise exception 'Community not found.'; end if;
 if exists(select 1 from public.area_community_bans b where b.community_id=p_community_id and b.user_id=v_user and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())) then
   raise exception 'You are currently banned from this community.';
 end if;
 insert into public.area_community_members(community_id,user_id,role) values(p_community_id,v_user,'member')
 on conflict(community_id,user_id) do nothing;
 return true;
end;
$function$;

create or replace function public.ban_area_community_member(p_community_id uuid,p_target_user_id uuid,p_reason text,p_duration_hours integer default null)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare v_actor uuid:=auth.uid(); v_actor_role text; v_target_role text; v_reason text:=btrim(coalesce(p_reason,'')); v_ban_id uuid;
begin
 if v_actor is null then raise exception 'Sign in to manage community bans.'; end if;
 if p_target_user_id is null or p_target_user_id=v_actor then raise exception 'Choose another citizen.'; end if;
 if char_length(v_reason)<3 or char_length(v_reason)>500 then raise exception 'Give a reason between 3 and 500 characters.'; end if;
 if p_duration_hours is not null and (p_duration_hours<1 or p_duration_hours>8760) then raise exception 'Ban duration must be between 1 hour and 365 days, or permanent.'; end if;
 perform 1 from public.area_communities c where c.id=p_community_id for update;
 if not found then raise exception 'Community not found.'; end if;
 select cm.role into v_actor_role from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_actor;
 if v_actor_role is null or v_actor_role not in ('owner','moderator') then raise exception 'Only this community’s owner or moderators can ban members.'; end if;
 select cm.role into v_target_role from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=p_target_user_id for update;
 if v_target_role is null then raise exception 'That citizen is not a member of this community.'; end if;
 if v_target_role='owner' then raise exception 'The community owner cannot be banned.'; end if;
 if v_target_role='moderator' and v_actor_role<>'owner' then raise exception 'Only the community owner can ban a moderator.'; end if;
 update public.area_community_bans set revoked_at=now(),revoked_by=null
 where community_id=p_community_id and user_id=p_target_user_id and revoked_at is null and expires_at is not null and expires_at<=now();
 if exists(select 1 from public.area_community_bans b where b.community_id=p_community_id and b.user_id=p_target_user_id and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())) then
   raise exception 'This citizen already has an active community ban.';
 end if;
 insert into public.area_community_bans(community_id,user_id,banned_by,reason,expires_at)
 values(p_community_id,p_target_user_id,v_actor,v_reason,case when p_duration_hours is null then null else now()+(p_duration_hours||' hours')::interval end)
 returning id into v_ban_id;
 delete from public.area_community_members where community_id=p_community_id and user_id=p_target_user_id;
 return v_ban_id;
end;
$function$;

create or replace function public.unban_area_community_member(p_community_id uuid,p_ban_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare v_actor uuid:=auth.uid(); v_actor_role text; v_banned_by uuid;
begin
 if v_actor is null then raise exception 'Sign in to manage community bans.'; end if;
 perform 1 from public.area_communities c where c.id=p_community_id for update;
 if not found then raise exception 'Community not found.'; end if;
 select cm.role into v_actor_role from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_actor;
 if v_actor_role is null or v_actor_role not in ('owner','moderator') then raise exception 'Only this community’s owner or moderators can lift bans.'; end if;
 select b.banned_by into v_banned_by from public.area_community_bans b
 where b.id=p_ban_id and b.community_id=p_community_id and b.revoked_at is null and (b.expires_at is null or b.expires_at>now()) for update;
 if v_banned_by is null then raise exception 'That ban is no longer active.'; end if;
 if v_actor_role='moderator' and v_banned_by<>v_actor then raise exception 'Moderators can only lift bans they personally issued.'; end if;
 update public.area_community_bans set revoked_at=now(),revoked_by=v_actor where id=p_ban_id and community_id=p_community_id and revoked_at is null;
 return true;
end;
$function$;

create or replace function public.get_area_community_bans(p_community_id uuid)
returns table(id uuid,user_id uuid,username text,display_name text,reason text,banned_at timestamptz,expires_at timestamptz,banned_by_username text)
language plpgsql stable security definer set search_path = ''
as $function$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sign in to view community bans.'; end if;
 if not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role in ('owner','moderator')) then
   raise exception 'Only this community’s owner or moderators can view bans.';
 end if;
 return query
 select b.id,b.user_id,p.username,p.display_name,b.reason,b.banned_at,b.expires_at,bp.username
 from public.area_community_bans b join public.profiles p on p.id=b.user_id join public.profiles bp on bp.id=b.banned_by
 where b.community_id=p_community_id and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())
 order by b.banned_at desc limit 100;
end;
$function$;

revoke all on function public.join_area_community(uuid) from public,anon;
grant execute on function public.join_area_community(uuid) to authenticated;
revoke all on function public.ban_area_community_member(uuid,uuid,text,integer) from public,anon;
grant execute on function public.ban_area_community_member(uuid,uuid,text,integer) to authenticated;
revoke all on function public.unban_area_community_member(uuid,uuid) from public,anon;
grant execute on function public.unban_area_community_member(uuid,uuid) to authenticated;
revoke all on function public.get_area_community_bans(uuid) from public,anon;
grant execute on function public.get_area_community_bans(uuid) to authenticated;
