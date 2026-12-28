begin;
do $$
declare
  v_slums text[];
  v_lapo text[];
  v_nepo text[];
  v_slums_threshold integer;
  v_lapo_threshold integer;
  v_nepo_threshold integer;
begin
  select array_agg(grade_title order by grade_step), min(charter_minimum_step)
    into v_slums, v_slums_threshold from public.get_area_grade_ladder('slums');
  select array_agg(grade_title order by grade_step), min(charter_minimum_step)
    into v_lapo, v_lapo_threshold from public.get_area_grade_ladder('lapo');
  select array_agg(grade_title order by grade_step), min(charter_minimum_step)
    into v_nepo, v_nepo_threshold from public.get_area_grade_ladder('nepo');

  if v_slums <> array['Street Rookie','Survivor','Street Material','Landlord','Made Man']::text[] or v_slums_threshold <> 4 then
    raise exception 'Slums grade ladder or charter threshold drifted.';
  end if;
  if v_lapo <> array['Hustler','Plug','Chairman','Big Boy','Senior Man']::text[] or v_lapo_threshold <> 3 then
    raise exception 'Lapo grade ladder or charter threshold drifted.';
  end if;
  if v_nepo <> array['Baby','Big Man','Oga','Odogwu','Billionaire']::text[] or v_nepo_threshold <> 2 then
    raise exception 'Nepo grade ladder or charter threshold drifted.';
  end if;
  if has_function_privilege('anon','public.get_area_grade_ladder(text)','execute') then
    raise exception 'Anonymous users must not execute the grade ladder RPC.';
  end if;
  if not has_function_privilege('authenticated','public.get_area_grade_ladder(text)','execute') then
    raise exception 'Authenticated users must execute the grade ladder RPC.';
  end if;
  if has_function_privilege('authenticated','private.area_grade_config(text)','execute') then
    raise exception 'Authenticated users must not execute the private grade helper.';
  end if;
end $$;
rollback;
