-- Restore citizen poll voting: row policies already constrain each voter to their own row.
grant insert, update on table public.poll_votes to authenticated;

-- Bootstrap the society's first real territory without requiring an owner console
-- that cannot yet be reached. Subsequent territories retain grade + owner review.
create or replace function public.create_area_founding_territory(p_name text, p_description text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_description text := btrim(coalesce(p_description, ''));
begin
  if v_user is null then
    raise exception 'Sign in to establish the first territory.';
  end if;
  if char_length(v_name) < 3 or char_length(v_name) > 60 then
    raise exception 'Territory name must be 3–60 characters.';
  end if;
  if char_length(v_description) > 500 then
    raise exception 'Territory description must be 500 characters or fewer.';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_user and area_entry_tier is not null
  ) then
    raise exception 'Complete your AREA entry before establishing a territory.';
  end if;

  perform pg_advisory_xact_lock(hashtext('area:first-founding-territory'));

  if exists (select 1 from public.agbero_territories where active = true) then
    raise exception 'The founding territory has already been established. Apply for a charter to create another.';
  end if;
  if exists (select 1 from public.agbero_territories where owner_id = v_user and active = true) then
    raise exception 'You already hold an active territory.';
  end if;

  insert into public.agbero_territories(owner_id, name, description, stamp_duty_ac, access_mode, active)
  values (v_user, v_name, v_description, 0, 'open', true)
  returning id into v_id;

  return v_id;
end;
$function$;

revoke all on function public.create_area_founding_territory(text, text) from public, anon;
grant execute on function public.create_area_founding_territory(text, text) to authenticated;

-- Let a report's author or directly affected participant withdraw a case
-- during independent witness review. Once it reaches a Wolves hearing, it
-- must finish through the existing jury process.
alter table public.community_cases drop constraint if exists community_cases_status_check;
alter table public.community_cases
  add constraint community_cases_status_check
  check (status = any (array['voting','upheld','dismissed','insufficient_votes','withdrawn']::text[]));

create or replace function public.withdraw_community_case(p_case_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_case public.community_cases;
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Sign in first.';
  end if;

  select * into v_case
  from public.community_cases
  where id = p_case_id
  for update;

  if v_case.id is null
     or v_case.phase <> 'witnessing'
     or v_case.status <> 'voting'
     or v_user not in (v_case.reporter_id, v_case.offended_user_id) then
    raise exception 'Only the reporting or directly affected citizen can close an active witness review.';
  end if;

  update public.community_cases
  set status = 'withdrawn', resolved_at = now()
  where id = p_case_id;

  update public.content_reports
  set status = 'dismissed'
  where id = v_case.source_report_id
    and status in ('open', 'under_review');

  return jsonb_build_object('status', 'withdrawn');
end;
$function$;

revoke all on function public.withdraw_community_case(uuid) from public, anon;
grant execute on function public.withdraw_community_case(uuid) to authenticated;
