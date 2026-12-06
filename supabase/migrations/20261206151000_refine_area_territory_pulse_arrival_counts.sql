create or replace function public.get_area_territory_pulse()
returns table (
  territory_id uuid,
  territory_name text,
  description text,
  owner_username text,
  active_citizens bigint,
  arrivals_last_7d bigint
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    t.id,
    t.name,
    coalesce(t.description, ''),
    coalesce(p.username, 'AREA'),
    count(m.id) filter (where m.status = 'inside')::bigint,
    count(m.id) filter (where m.entered_at >= now() - interval '7 days')::bigint
  from public.agbero_territories t
  left join public.profiles p on p.id = t.owner_id
  left join public.agbero_memberships m on m.territory_id = t.id
  where t.active = true
  group by t.id, t.name, t.description, p.username, t.created_at
  order by t.created_at asc;
$function$;
revoke all on function public.get_area_territory_pulse() from public;
grant execute on function public.get_area_territory_pulse() to anon, authenticated;
