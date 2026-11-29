-- Community member directory and founder moderation controls.
create or replace function public.get_area_community_members(p_community_id uuid)
returns table(user_id uuid, username text, display_name text, area_class text, area_grade text, role text, joined_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $function$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sign in to view community members.'; end if;
  if not exists (select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user) then
    raise exception 'Join this community to view its member directory.';
  end if;
  return query
    select cm.user_id,p.username,p.display_name,p.area_class,p.area_grade,cm.role,cm.joined_at
    from public.area_community_members cm join public.profiles p on p.id=cm.user_id
    where cm.community_id=p_community_id
    order by case cm.role when 'owner' then 0 when 'moderator' then 1 else 2 end,cm.joined_at asc
    limit 200;
end;
$function$;
revoke all on function public.get_area_community_members(uuid) from public,anon;
grant execute on function public.get_area_community_members(uuid) to authenticated;

create or replace function public.manage_area_community_member(p_community_id uuid,p_target_user_id uuid,p_action text)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare v_actor uuid:=auth.uid(); v_owner uuid; v_target_role text;
begin
  if v_actor is null then raise exception 'Sign in to manage community members.'; end if;
  if p_action not in ('promote','demote','remove') then raise exception 'Unsupported member action.'; end if;
  select c.created_by into v_owner from public.area_communities c where c.id=p_community_id for update;
  if v_owner is null then raise exception 'Community not found.'; end if;
  if v_owner<>v_actor or not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_actor and cm.role='owner') then
    raise exception 'Only the community founder can manage member roles.';
  end if;
  if p_target_user_id=v_actor then raise exception 'You cannot change your own founder role.'; end if;
  select cm.role into v_target_role from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=p_target_user_id for update;
  if v_target_role is null then raise exception 'That citizen is not a member of this community.'; end if;
  if v_target_role='owner' or p_target_user_id=v_owner then raise exception 'The founder role cannot be changed here.'; end if;
  if p_action='promote' then
    if v_target_role<>'member' then raise exception 'Only ordinary members can be promoted.'; end if;
    update public.area_community_members set role='moderator' where community_id=p_community_id and user_id=p_target_user_id;
  elsif p_action='demote' then
    if v_target_role<>'moderator' then raise exception 'Only moderators can be demoted.'; end if;
    update public.area_community_members set role='member' where community_id=p_community_id and user_id=p_target_user_id;
  else
    delete from public.area_community_members where community_id=p_community_id and user_id=p_target_user_id;
  end if;
  return true;
end;
$function$;
revoke all on function public.manage_area_community_member(uuid,uuid,text) from public,anon;
grant execute on function public.manage_area_community_member(uuid,uuid,text) to authenticated;
