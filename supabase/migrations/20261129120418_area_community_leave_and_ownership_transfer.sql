-- Complete community membership lifecycle: self-leave and atomic founder handoff.
create or replace function public.leave_area_community(p_community_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_role text;
begin
  if v_user is null then raise exception 'Sign in to leave this community.'; end if;
  select cm.role into v_role from public.area_community_members cm
  where cm.community_id=p_community_id and cm.user_id=v_user for update;
  if v_role is null then raise exception 'You are not a member of this community.'; end if;
  if v_role='owner' then raise exception 'Transfer ownership before leaving this community.'; end if;
  delete from public.area_community_members where community_id=p_community_id and user_id=v_user;
  return true;
end;
$function$;

create or replace function public.transfer_area_community_ownership(p_community_id uuid,p_target_user_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_owner uuid;
  v_target_role text;
begin
  if v_user is null then raise exception 'Sign in to transfer community ownership.'; end if;
  if p_target_user_id is null or p_target_user_id=v_user then raise exception 'Choose another community member to receive ownership.'; end if;
  select c.created_by into v_owner from public.area_communities c where c.id=p_community_id for update;
  if v_owner is null then raise exception 'Community not found.'; end if;
  if v_owner<>v_user then raise exception 'Only the current founder can transfer ownership.'; end if;
  if not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role='owner') then
    raise exception 'Your founder membership could not be verified.';
  end if;
  select cm.role into v_target_role from public.area_community_members cm
  where cm.community_id=p_community_id and cm.user_id=p_target_user_id for update;
  if v_target_role is null then raise exception 'The new owner must already be a member.'; end if;
  if v_target_role='owner' then raise exception 'That citizen is already an owner.'; end if;
  update public.area_community_members set role='member' where community_id=p_community_id and user_id=v_user and role='owner';
  update public.area_community_members set role='owner' where community_id=p_community_id and user_id=p_target_user_id;
  update public.area_communities set created_by=p_target_user_id where id=p_community_id and created_by=v_user;
  if not found then raise exception 'Ownership changed concurrently. Refresh and try again.'; end if;
  return true;
end;
$function$;

revoke all on function public.leave_area_community(uuid) from public,anon;
grant execute on function public.leave_area_community(uuid) to authenticated;
revoke all on function public.transfer_area_community_ownership(uuid,uuid) from public,anon;
grant execute on function public.transfer_area_community_ownership(uuid,uuid) to authenticated;
