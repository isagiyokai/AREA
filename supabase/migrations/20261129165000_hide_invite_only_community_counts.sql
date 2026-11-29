create or replace function public.get_area_community_counts()
returns table(community_id uuid, member_count bigint)
language sql
stable
security definer
set search_path = ''
as $function$
  select c.id, count(m.user_id)::bigint
  from public.area_communities c
  left join public.area_community_members m on m.community_id = c.id
  where c.access_mode <> 'invite_only'
  group by c.id;
$function$;
