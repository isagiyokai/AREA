grant select on public.area_chronicle_discussions to anon, authenticated;
create or replace function public.admin_publish_area_chronicle_decision(
  p_title text,p_body text,p_options text[],p_closes_at timestamptz default null,p_territory_id uuid default null
)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_entry_id uuid;
  v_options text[] := array[]::text[];
  v_option text;
begin
  if not public.is_area_admin() then raise exception 'Owner access required.'; end if;
  if length(trim(coalesce(p_title,''))) not between 4 and 120 then raise exception 'Title must be between 4 and 120 characters.'; end if;
  if length(trim(coalesce(p_body,''))) not between 1 and 5000 then raise exception 'Entry must be between 1 and 5,000 characters.'; end if;
  if coalesce(cardinality(p_options),0) not between 2 and 4 then raise exception 'A decision needs 2–4 options.'; end if;
  foreach v_option in array p_options loop
    if length(trim(coalesce(v_option,''))) not between 1 and 100 then raise exception 'Each option must contain 1–100 characters.'; end if;
    if exists (select 1 from unnest(v_options) as existing(option_text) where lower(existing.option_text)=lower(trim(v_option))) then raise exception 'Decision options must be different.'; end if;
    v_options := array_append(v_options,trim(v_option));
  end loop;
  if p_closes_at is not null and (p_closes_at <= now() or p_closes_at > now() + interval '90 days') then raise exception 'Decision closing time must be within the next 90 days.'; end if;
  if p_territory_id is not null and not exists (select 1 from public.agbero_territories t where t.id=p_territory_id and t.active=true) then raise exception 'Choose an active territory.'; end if;
  insert into public.area_chronicle_entries(title,body,entry_type,status,territory_id,created_by,published_at)
  values(trim(p_title),trim(p_body),'decision','published',p_territory_id,auth.uid(),now()) returning id into v_entry_id;
  insert into public.area_chronicle_decisions(entry_id,options,closes_at) values(v_entry_id,v_options,p_closes_at);
  return v_entry_id;
end;
$function$;
revoke all on function public.admin_publish_area_chronicle_decision(text,text,text[],timestamptz,uuid) from public,anon;
grant execute on function public.admin_publish_area_chronicle_decision(text,text,text[],timestamptz,uuid) to authenticated;
