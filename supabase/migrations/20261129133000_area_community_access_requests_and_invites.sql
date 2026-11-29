-- Community access modes, join requests, invitation links and controlled redemption.
alter table public.area_communities add column if not exists access_mode text not null default 'open';
alter table public.area_communities add constraint area_communities_access_mode_check check(access_mode in ('open','approval','invite_only'));
create table public.area_community_join_requests(
 id uuid primary key default gen_random_uuid(),community_id uuid not null references public.area_communities(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,message text not null default '',
 status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn')),
 created_at timestamptz not null default now(),reviewed_at timestamptz,reviewed_by uuid references public.profiles(id) on delete set null,
 review_note text not null default '',check(char_length(message)<=500),check(char_length(review_note)<=300));
create unique index area_community_one_pending_join_request on public.area_community_join_requests(community_id,user_id) where status='pending';
create index area_community_join_requests_queue on public.area_community_join_requests(community_id,created_at desc) where status='pending';
alter table public.area_community_join_requests enable row level security;
revoke all on table public.area_community_join_requests from public,anon,authenticated;
create table public.area_community_invites(
 id uuid primary key default gen_random_uuid(),community_id uuid not null references public.area_communities(id) on delete cascade,
 token_hash text not null unique,created_by uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),expires_at timestamptz not null,
 max_uses integer not null default 1 check(max_uses between 1 and 1000),
 uses_count integer not null default 0 check(uses_count between 0 and max_uses),
 revoked_at timestamptz,revoked_by uuid references public.profiles(id) on delete set null);
create index area_community_invites_active on public.area_community_invites(community_id,expires_at) where revoked_at is null;
alter table public.area_community_invites enable row level security;
revoke all on table public.area_community_invites from public,anon,authenticated;

create or replace function public.set_area_community_access_mode(p_community_id uuid,p_access_mode text)
returns boolean language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid(); v_owner uuid;
begin
 if v_user is null then raise exception 'Sign in to change community access.'; end if;
 if p_access_mode not in ('open','approval','invite_only') then raise exception 'Choose a valid access mode.'; end if;
 select c.created_by into v_owner from public.area_communities c where c.id=p_community_id for update;
 if v_owner is null then raise exception 'Community not found.'; end if;
 if v_owner<>v_user or not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role='owner') then raise exception 'Only the community owner can change access rules.'; end if;
 update public.area_communities set access_mode=p_access_mode where id=p_community_id; return true;
end;$f$;

create or replace function public.request_area_community_join(p_community_id uuid,p_message text default '')
returns uuid language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid(); v_mode text; v_request uuid; v_message text:=btrim(coalesce(p_message,''));
begin
 if v_user is null then raise exception 'Sign in to request access.'; end if;
 if char_length(v_message)>500 then raise exception 'Request note must be 500 characters or fewer.'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_user and p.area_entry_tier is not null) then raise exception 'Complete your AREA entry before joining communities.'; end if;
 if exists(select 1 from public.citizen_penances cp where cp.user_id=v_user and cp.ends_at>now()) then raise exception 'You cannot join a community while serving an active penance.'; end if;
 if exists(select 1 from public.agbero_territories t where t.active=true) and not exists(select 1 from public.agbero_memberships m where m.citizen_id=v_user and m.status='inside') then raise exception 'Enter an active territory before participating in the street.'; end if;
 select c.access_mode into v_mode from public.area_communities c where c.id=p_community_id for update;
 if v_mode is null then raise exception 'Community not found.'; end if;
 if v_mode<>'approval' then raise exception 'This community is not accepting join requests.'; end if;
 if exists(select 1 from public.area_community_bans b where b.community_id=p_community_id and b.user_id=v_user and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())) then raise exception 'You are currently banned from this community.'; end if;
 if exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user) then raise exception 'You are already a member.'; end if;
 insert into public.area_community_join_requests(community_id,user_id,message) values(p_community_id,v_user,v_message) returning id into v_request; return v_request;
exception when unique_violation then raise exception 'You already have a pending request for this community.';
end;$f$;

create or replace function public.get_my_area_community_join_request(p_community_id uuid)
returns table(request_id uuid,status text,message text,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sign in to view your request.'; end if;
 return query select r.id,r.status,r.message,r.created_at from public.area_community_join_requests r where r.community_id=p_community_id and r.user_id=v_user and r.status in ('pending','approved','rejected') order by r.created_at desc limit 1;
end;$f$;

create or replace function public.get_area_community_join_requests(p_community_id uuid)
returns table(request_id uuid,user_id uuid,username text,display_name text,message text,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sign in to review requests.'; end if;
 if not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role in ('owner','moderator')) then raise exception 'Only this community’s owner or moderators can review requests.'; end if;
 return query select r.id,r.user_id,p.username,p.display_name,r.message,r.created_at from public.area_community_join_requests r join public.profiles p on p.id=r.user_id where r.community_id=p_community_id and r.status='pending' order by r.created_at asc limit 100;
end;$f$;

create or replace function public.review_area_community_join_request(p_community_id uuid,p_request_id uuid,p_decision text,p_review_note text default '')
returns boolean language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid(); v_role text; v_target uuid; v_status text; v_note text:=btrim(coalesce(p_review_note,''));
begin
 if v_user is null then raise exception 'Sign in to review requests.'; end if;
 if p_decision not in ('approve','reject') then raise exception 'Choose approve or reject.'; end if;
 if char_length(v_note)>300 then raise exception 'Review note must be 300 characters or fewer.'; end if;
 perform 1 from public.area_communities c where c.id=p_community_id for update;
 if not found then raise exception 'Community not found.'; end if;
 select cm.role into v_role from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user;
 if v_role is null or v_role not in ('owner','moderator') then raise exception 'Only this community’s owner or moderators can review requests.'; end if;
 select r.user_id,r.status into v_target,v_status from public.area_community_join_requests r where r.id=p_request_id and r.community_id=p_community_id for update;
 if v_status is distinct from 'pending' then raise exception 'This request is no longer pending.'; end if;
 if p_decision='approve' then
  if exists(select 1 from public.area_community_bans b where b.community_id=p_community_id and b.user_id=v_target and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())) then raise exception 'This citizen is currently banned from the community.'; end if;
  insert into public.area_community_members(community_id,user_id,role) values(p_community_id,v_target,'member') on conflict(community_id,user_id) do nothing;
  update public.area_community_join_requests set status='approved',reviewed_at=now(),reviewed_by=v_user,review_note=v_note where id=p_request_id and community_id=p_community_id and status='pending';
 else
  update public.area_community_join_requests set status='rejected',reviewed_at=now(),reviewed_by=v_user,review_note=v_note where id=p_request_id and community_id=p_community_id and status='pending';
 end if; return true;
end;$f$;

create or replace function public.create_area_community_invite(p_community_id uuid,p_expires_hours integer default 168,p_max_uses integer default 1)
returns table(invite_id uuid,invite_token text) language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid(); v_owner uuid; v_token text; v_id uuid;
begin
 if v_user is null then raise exception 'Sign in to create invitations.'; end if;
 if p_expires_hours<1 or p_expires_hours>720 then raise exception 'Invitation expiry must be between 1 hour and 30 days.'; end if;
 if p_max_uses<1 or p_max_uses>1000 then raise exception 'Invitation use limit must be between 1 and 1000.'; end if;
 select c.created_by into v_owner from public.area_communities c where c.id=p_community_id for update;
 if v_owner is null then raise exception 'Community not found.'; end if;
 if v_owner<>v_user or not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role='owner') then raise exception 'Only the community owner can create invitation links.'; end if;
 v_token:=encode(extensions.gen_random_bytes(24),'hex');
 insert into public.area_community_invites(community_id,token_hash,created_by,expires_at,max_uses) values(p_community_id,encode(extensions.digest(convert_to(v_token,'UTF8'),'sha256'),'hex'),v_user,now()+(p_expires_hours||' hours')::interval,p_max_uses) returning id into v_id;
 return query select v_id,v_token;
end;$f$;

create or replace function public.get_area_community_invites(p_community_id uuid)
returns table(invite_id uuid,created_at timestamptz,expires_at timestamptz,max_uses integer,uses_count integer,revoked_at timestamptz)
language plpgsql stable security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sign in to view invitations.'; end if;
 if not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role='owner') then raise exception 'Only the community owner can view invitations.'; end if;
 return query select i.id,i.created_at,i.expires_at,i.max_uses,i.uses_count,i.revoked_at from public.area_community_invites i where i.community_id=p_community_id order by i.created_at desc limit 50;
end;$f$;

create or replace function public.revoke_area_community_invite(p_community_id uuid,p_invite_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sign in to revoke invitations.'; end if;
 if not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role='owner') then raise exception 'Only the community owner can revoke invitations.'; end if;
 update public.area_community_invites set revoked_at=now(),revoked_by=v_user where id=p_invite_id and community_id=p_community_id and revoked_at is null;
 if not found then raise exception 'Invitation is already revoked or does not exist.'; end if; return true;
end;$f$;

create or replace function public.redeem_area_community_invite(p_invite_token text)
returns uuid language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid(); v_community uuid; v_invite_id uuid; v_expires timestamptz; v_max integer; v_uses integer; v_revoked timestamptz;
begin
 if v_user is null then raise exception 'Sign in to use an invitation.'; end if;
 if p_invite_token is null or char_length(p_invite_token)<>48 or p_invite_token !~ '^[a-f0-9]{48}$' then raise exception 'This invitation link is invalid.'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_user and p.area_entry_tier is not null) then raise exception 'Complete your AREA entry before joining communities.'; end if;
 if exists(select 1 from public.citizen_penances cp where cp.user_id=v_user and cp.ends_at>now()) then raise exception 'You cannot join a community while serving an active penance.'; end if;
 if exists(select 1 from public.agbero_territories t where t.active=true) and not exists(select 1 from public.agbero_memberships m where m.citizen_id=v_user and m.status='inside') then raise exception 'Enter an active territory before participating in the street.'; end if;
 select i.id,i.community_id,i.expires_at,i.max_uses,i.uses_count,i.revoked_at into v_invite_id,v_community,v_expires,v_max,v_uses,v_revoked
 from public.area_community_invites i where i.token_hash=encode(extensions.digest(convert_to(p_invite_token,'UTF8'),'sha256'),'hex') for update;
 if v_invite_id is null then raise exception 'This invitation link is invalid.'; end if;
 if v_revoked is not null then raise exception 'This invitation has been revoked.'; end if;
 if v_expires<=now() then raise exception 'This invitation has expired.'; end if;
 if v_uses>=v_max then raise exception 'This invitation has reached its use limit.'; end if;
 if exists(select 1 from public.area_community_bans b where b.community_id=v_community and b.user_id=v_user and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())) then raise exception 'You are currently banned from this community.'; end if;
 insert into public.area_community_members(community_id,user_id,role) values(v_community,v_user,'member') on conflict(community_id,user_id) do nothing;
 update public.area_community_invites set uses_count=uses_count+1 where id=v_invite_id and uses_count<v_max and revoked_at is null and expires_at>now();
 if not found then raise exception 'This invitation is no longer available.'; end if;
 return v_community;
end;$f$;

create or replace function public.join_area_community(p_community_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid(); v_mode text;
begin
 if v_user is null then raise exception 'Sign in to join a community.'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_user and p.area_entry_tier is not null) then raise exception 'Complete your AREA entry before joining communities.'; end if;
 if exists(select 1 from public.citizen_penances cp where cp.user_id=v_user and cp.ends_at>now()) then raise exception 'You cannot join a community while serving an active penance.'; end if;
 if exists(select 1 from public.agbero_territories t where t.active=true) and not exists(select 1 from public.agbero_memberships m where m.citizen_id=v_user and m.status='inside') then raise exception 'Enter an active territory before participating in the street.'; end if;
 select c.access_mode into v_mode from public.area_communities c where c.id=p_community_id for update;
 if v_mode is null then raise exception 'Community not found.'; end if;
 if v_mode='approval' then raise exception 'This community requires approval. Send a join request instead.'; end if;
 if v_mode='invite_only' then raise exception 'This community is invite-only. Use an invitation link.'; end if;
 if exists(select 1 from public.area_community_bans b where b.community_id=p_community_id and b.user_id=v_user and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())) then raise exception 'You are currently banned from this community.'; end if;
 insert into public.area_community_members(community_id,user_id,role) values(p_community_id,v_user,'member') on conflict(community_id,user_id) do nothing; return true;
end;$f$;

revoke all on function public.set_area_community_access_mode(uuid,text) from public,anon; grant execute on function public.set_area_community_access_mode(uuid,text) to authenticated;
revoke all on function public.request_area_community_join(uuid,text) from public,anon; grant execute on function public.request_area_community_join(uuid,text) to authenticated;
revoke all on function public.get_my_area_community_join_request(uuid) from public,anon; grant execute on function public.get_my_area_community_join_request(uuid) to authenticated;
revoke all on function public.get_area_community_join_requests(uuid) from public,anon; grant execute on function public.get_area_community_join_requests(uuid) to authenticated;
revoke all on function public.review_area_community_join_request(uuid,uuid,text,text) from public,anon; grant execute on function public.review_area_community_join_request(uuid,uuid,text,text) to authenticated;
revoke all on function public.create_area_community_invite(uuid,integer,integer) from public,anon; grant execute on function public.create_area_community_invite(uuid,integer,integer) to authenticated;
revoke all on function public.get_area_community_invites(uuid) from public,anon; grant execute on function public.get_area_community_invites(uuid) to authenticated;
revoke all on function public.revoke_area_community_invite(uuid,uuid) from public,anon; grant execute on function public.revoke_area_community_invite(uuid,uuid) to authenticated;
revoke all on function public.redeem_area_community_invite(text) from public,anon; grant execute on function public.redeem_area_community_invite(text) to authenticated;
revoke all on function public.join_area_community(uuid) from public,anon; grant execute on function public.join_area_community(uuid) to authenticated;
