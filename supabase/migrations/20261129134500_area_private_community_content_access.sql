-- Enforce invite-only community visibility at the row level.
drop policy if exists "Posts readable by everyone" on public.posts;
create policy "Posts readable by community access rules" on public.posts for select to anon,authenticated
using (community_id is null or exists(select 1 from public.area_communities c where c.id=posts.community_id and (c.access_mode<>'invite_only' or exists(select 1 from public.area_community_members cm where cm.community_id=c.id and cm.user_id=(select auth.uid())))));
drop policy if exists "Replies readable by everyone" on public.replies;
create policy "Replies readable by community access rules" on public.replies for select to anon,authenticated
using (exists(select 1 from public.posts p where p.id=replies.post_id and (p.community_id is null or exists(select 1 from public.area_communities c where c.id=p.community_id and (c.access_mode<>'invite_only' or exists(select 1 from public.area_community_members cm where cm.community_id=c.id and cm.user_id=(select auth.uid())))))));
drop policy if exists "Polls are public" on public.post_polls;
create policy "Polls follow community access" on public.post_polls for select to anon,authenticated
using (exists(select 1 from public.posts p where p.id=post_polls.post_id and (p.community_id is null or exists(select 1 from public.area_communities c where c.id=p.community_id and (c.access_mode<>'invite_only' or exists(select 1 from public.area_community_members cm where cm.community_id=c.id and cm.user_id=(select auth.uid())))))));
drop policy if exists "Poll options are public" on public.poll_options;
create policy "Poll options follow community access" on public.poll_options for select to anon,authenticated
using (exists(select 1 from public.post_polls pp join public.posts p on p.id=pp.post_id where pp.id=poll_options.poll_id and (p.community_id is null or exists(select 1 from public.area_communities c where c.id=p.community_id and (c.access_mode<>'invite_only' or exists(select 1 from public.area_community_members cm where cm.community_id=c.id and cm.user_id=(select auth.uid())))))));
drop policy if exists "Poll votes are public" on public.poll_votes;
create policy "Poll votes follow community access" on public.poll_votes for select to anon,authenticated
using (exists(select 1 from public.post_polls pp join public.posts p on p.id=pp.post_id where pp.id=poll_votes.poll_id and (p.community_id is null or exists(select 1 from public.area_communities c where c.id=p.community_id and (c.access_mode<>'invite_only' or exists(select 1 from public.area_community_members cm where cm.community_id=c.id and cm.user_id=(select auth.uid())))))));
create or replace function public.review_area_community_join_request(p_community_id uuid,p_request_id uuid,p_decision text,p_review_note text default '')
returns boolean language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid(); v_role text; v_target uuid; v_status text; v_mode text; v_note text:=btrim(coalesce(p_review_note,''));
begin
 if v_user is null then raise exception 'Sign in to review requests.'; end if;
 if p_decision not in ('approve','reject') then raise exception 'Choose approve or reject.'; end if;
 if char_length(v_note)>300 then raise exception 'Review note must be 300 characters or fewer.'; end if;
 select c.access_mode into v_mode from public.area_communities c where c.id=p_community_id for update;
 if v_mode is null then raise exception 'Community not found.'; end if;
 select cm.role into v_role from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user;
 if v_role is null or v_role not in ('owner','moderator') then raise exception 'Only this community’s owner or moderators can review requests.'; end if;
 select r.user_id,r.status into v_target,v_status from public.area_community_join_requests r where r.id=p_request_id and r.community_id=p_community_id for update;
 if v_status is distinct from 'pending' then raise exception 'This request is no longer pending.'; end if;
 if p_decision='approve' then
  if v_mode<>'approval' then raise exception 'This community is no longer accepting join requests.'; end if;
  if not exists(select 1 from public.profiles p where p.id=v_target and p.area_entry_tier is not null) then raise exception 'The applicant must complete AREA entry before joining.'; end if;
  if exists(select 1 from public.citizen_penances cp where cp.user_id=v_target and cp.ends_at>now()) then raise exception 'The applicant is currently serving a penance.'; end if;
  if exists(select 1 from public.agbero_territories t where t.active=true) and not exists(select 1 from public.agbero_memberships m where m.citizen_id=v_target and m.status='inside') then raise exception 'The applicant must enter an active territory before joining.'; end if;
  if exists(select 1 from public.area_community_bans b where b.community_id=p_community_id and b.user_id=v_target and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())) then raise exception 'This citizen is currently banned from the community.'; end if;
  insert into public.area_community_members(community_id,user_id,role) values(p_community_id,v_target,'member') on conflict(community_id,user_id) do nothing;
  update public.area_community_join_requests set status='approved',reviewed_at=now(),reviewed_by=v_user,review_note=v_note where id=p_request_id and community_id=p_community_id and status='pending';
 else
  update public.area_community_join_requests set status='rejected',reviewed_at=now(),reviewed_by=v_user,review_note=v_note where id=p_request_id and community_id=p_community_id and status='pending';
 end if; return true;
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
 select i.id,i.community_id,i.expires_at,i.max_uses,i.uses_count,i.revoked_at into v_invite_id,v_community,v_expires,v_max,v_uses,v_revoked from public.area_community_invites i where i.token_hash=encode(extensions.digest(convert_to(p_invite_token,'UTF8'),'sha256'),'hex') for update;
 if v_invite_id is null then raise exception 'This invitation link is invalid.'; end if;
 if v_revoked is not null then raise exception 'This invitation has been revoked.'; end if;
 if v_expires<=now() then raise exception 'This invitation has expired.'; end if;
 if v_uses>=v_max then raise exception 'This invitation has reached its use limit.'; end if;
 if exists(select 1 from public.area_community_members cm where cm.community_id=v_community and cm.user_id=v_user) then raise exception 'You are already a member of this community.'; end if;
 if exists(select 1 from public.area_community_bans b where b.community_id=v_community and b.user_id=v_user and b.revoked_at is null and (b.expires_at is null or b.expires_at>now())) then raise exception 'You are currently banned from this community.'; end if;
 insert into public.area_community_members(community_id,user_id,role) values(v_community,v_user,'member');
 update public.area_community_invites set uses_count=uses_count+1 where id=v_invite_id and uses_count<v_max and revoked_at is null and expires_at>now();
 if not found then raise exception 'This invitation is no longer available.'; end if; return v_community;
end;$f$;
revoke all on function public.review_area_community_join_request(uuid,uuid,text,text) from public,anon;
grant execute on function public.review_area_community_join_request(uuid,uuid,text,text) to authenticated;
revoke all on function public.redeem_area_community_invite(text) from public,anon;
grant execute on function public.redeem_area_community_invite(text) to authenticated;
