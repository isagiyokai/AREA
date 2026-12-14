-- Reconstructed from retained PostgreSQL DDL query text for remote
-- migration 20261206161435 / 20261206173000_area_chronicle_consequence_chain.
-- This source recovery is not a new production migration.

alter table public.area_chronicle_entries
  add column if not exists follows_entry_id uuid references public.area_chronicle_entries(id) on delete set null;

create index if not exists area_chronicle_entries_follows_idx
  on public.area_chronicle_entries(follows_entry_id)
  where follows_entry_id is not null;

create or replace function public.admin_publish_area_chronicle_followup(
  p_title text,
  p_body text,
  p_entry_type text,
  p_territory_id uuid default null,
  p_follows_entry_id uuid default null
)
returns public.area_chronicle_entries
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry public.area_chronicle_entries;
begin
  if not public.is_area_admin() then raise exception 'Owner access required.'; end if;
  if p_entry_type not in ('chapter','clue') then raise exception 'Follow-ups must be a chapter or clue.'; end if;
  if length(trim(coalesce(p_title,''))) not between 4 and 120 then raise exception 'Title must be between 4 and 120 characters.'; end if;
  if length(trim(coalesce(p_body,''))) not between 1 and 5000 then raise exception 'Entry must be between 1 and 5,000 characters.'; end if;
  if p_follows_entry_id is not null and not exists (
    select 1 from public.area_chronicle_entries e
    where e.id=p_follows_entry_id and e.status='published'
  ) then raise exception 'Choose an existing published Chronicle entry.'; end if;
  if p_territory_id is not null and not exists (
    select 1 from public.agbero_territories t where t.id=p_territory_id and t.active=true
  ) then raise exception 'Choose an active territory.'; end if;
  insert into public.area_chronicle_entries
    (title,body,entry_type,status,territory_id,created_by,published_at,follows_entry_id)
  values
    (trim(p_title),trim(p_body),p_entry_type,'published',p_territory_id,auth.uid(),now(),p_follows_entry_id)
  returning * into v_entry;
  return v_entry;
end;
$function$;

revoke all on function public.admin_publish_area_chronicle_followup(text,text,text,uuid,uuid) from public,anon;
grant execute on function public.admin_publish_area_chronicle_followup(text,text,text,uuid,uuid) to authenticated;
