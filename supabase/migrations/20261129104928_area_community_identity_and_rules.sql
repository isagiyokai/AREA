alter table public.area_communities
  add column if not exists rules text not null default ''
  check (char_length(rules) <= 1200);

create or replace function public.update_area_community_settings(p_community_id uuid,p_name text,p_description text,p_rules text)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_name text:=btrim(coalesce(p_name,''));
  v_description text:=btrim(coalesce(p_description,''));
  v_rules text:=btrim(coalesce(p_rules,''));
  v_owner uuid;
begin
  if v_user is null then raise exception 'Sign in to edit this community.'; end if;
  select c.created_by into v_owner from public.area_communities c where c.id=p_community_id for update;
  if v_owner is null then raise exception 'Community not found.'; end if;
  if v_owner<>v_user or not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role='owner') then
    raise exception 'Only the community founder can edit its identity and rules.';
  end if;
  if char_length(v_name) not between 3 and 48 then raise exception 'Community name must be 3–48 characters.'; end if;
  if char_length(v_description)>280 then raise exception 'Description must be 280 characters or fewer.'; end if;
  if char_length(v_rules)>1200 then raise exception 'Community rules must be 1,200 characters or fewer.'; end if;
  update public.area_communities set name=v_name,description=v_description,rules=v_rules where id=p_community_id;
  return true;
end;
$function$;
revoke all on function public.update_area_community_settings(uuid,text,text,text) from public,anon;
grant execute on function public.update_area_community_settings(uuid,text,text,text) to authenticated;
