create or replace function public.is_area_admin_profile(p_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$
 select exists(select 1 from private.area_admins a where a.user_id=p_user_id);
$function$;
revoke all on function public.is_area_admin_profile(uuid) from public;
grant execute on function public.is_area_admin_profile(uuid) to anon,authenticated;
insert into private.area_admins(user_id)
select id from public.profiles where username='mrrobot'
on conflict(user_id) do nothing;
