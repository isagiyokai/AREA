create table if not exists public.area_chronicle_entries (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 4 and 120),
  body text not null check (length(trim(body)) between 1 and 5000),
  entry_type text not null check (entry_type in ('chapter','clue','decision','outcome')),
  status text not null default 'published' check (status in ('draft','published')),
  territory_id uuid references public.agbero_territories(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists area_chronicle_entries_public_idx
  on public.area_chronicle_entries(status, published_at desc);
alter table public.area_chronicle_entries enable row level security;
revoke all on public.area_chronicle_entries from public, anon, authenticated;
grant select on public.area_chronicle_entries to anon, authenticated;
drop policy if exists "Published chronicle entries are public" on public.area_chronicle_entries;
create policy "Published chronicle entries are public"
  on public.area_chronicle_entries for select to anon, authenticated
  using (status = 'published' or public.is_area_admin());

create or replace function public.admin_publish_area_chronicle_entry(
  p_title text,
  p_body text,
  p_entry_type text,
  p_territory_id uuid default null
)
returns public.area_chronicle_entries
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry public.area_chronicle_entries;
begin
  if not public.is_area_admin() then
    raise exception 'Owner access required.';
  end if;
  if length(trim(coalesce(p_title, ''))) not between 4 and 120 then
    raise exception 'Title must be between 4 and 120 characters.';
  end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 5000 then
    raise exception 'Entry must be between 1 and 5,000 characters.';
  end if;
  if p_entry_type not in ('chapter', 'clue', 'decision', 'outcome') then
    raise exception 'Choose a valid Chronicle entry type.';
  end if;
  if p_territory_id is not null and not exists (
    select 1 from public.agbero_territories t
    where t.id = p_territory_id and t.active = true
  ) then
    raise exception 'Choose an active territory.';
  end if;
  insert into public.area_chronicle_entries
    (title, body, entry_type, status, territory_id, created_by, published_at)
  values
    (trim(p_title), trim(p_body), p_entry_type, 'published', p_territory_id, auth.uid(), now())
  returning * into v_entry;
  return v_entry;
end;
$function$;
revoke all on function public.admin_publish_area_chronicle_entry(text, text, text, uuid) from public, anon;
grant execute on function public.admin_publish_area_chronicle_entry(text, text, text, uuid) to authenticated;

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
    count(m.id)::bigint,
    count(m.id) filter (where m.entered_at >= now() - interval '7 days')::bigint
  from public.agbero_territories t
  left join public.profiles p on p.id = t.owner_id
  left join public.agbero_memberships m
    on m.territory_id = t.id and m.status = 'inside'
  where t.active = true
  group by t.id, t.name, t.description, p.username, t.created_at
  order by t.created_at asc;
$function$;
revoke all on function public.get_area_territory_pulse() from public;
grant execute on function public.get_area_territory_pulse() to anon, authenticated;
