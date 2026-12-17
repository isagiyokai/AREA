begin;

insert into public.profiles (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000004');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select public.complete_area_awakening('{}'::jsonb, null);
reset role;

do $skip$
declare
  v private.area_entry_awakening;
begin
  select * into v from private.area_entry_awakening where user_id = '10000000-0000-4000-8000-000000000001';
  if v.user_id is null then raise exception 'Skipping every question did not create an awakening.'; end if;
  if v.survey_answers <> '{}'::jsonb then raise exception 'Skipped survey should be stored as an empty object.'; end if;
  if v.reflection_key not in ('will', 'knowledge', 'people', 'change') then raise exception 'Skipped reflection did not receive a valid random ability.'; end if;
  if v.ability_key not in ('iron_will', 'pattern_sight', 'human_thread', 'adaptation') then raise exception 'Skipped reflection returned an unknown ability.'; end if;
end;
$skip$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select public.complete_area_awakening('{"q1":"move"}'::jsonb, 'change');
reset role;

do $retry$
declare
  v private.area_entry_awakening;
begin
  select * into v from private.area_entry_awakening where user_id = '10000000-0000-4000-8000-000000000001';
  if v.survey_answers <> '{}'::jsonb then raise exception 'Retry overwrote the original survey.'; end if;
end;
$retry$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
set local role authenticated;
select public.complete_area_awakening('{"q2":"connect"}'::jsonb, null);
reset role;

do $partial$
declare
  v private.area_entry_awakening;
begin
  select * into v from private.area_entry_awakening where user_id = '10000000-0000-4000-8000-000000000002';
  if v.survey_answers <> '{"q2":"connect"}'::jsonb then raise exception 'Partial answers were not preserved exactly.'; end if;
  if v.reflection_key not in ('will', 'knowledge', 'people', 'change') then raise exception 'Partial answer path did not receive a valid ability.'; end if;
end;
$partial$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
set local role authenticated;
select public.complete_area_awakening('{"q1":"pattern","q3":"rebuild"}'::jsonb, 'knowledge');
reset role;

do $chosen$
declare
  v private.area_entry_awakening;
begin
  select * into v from private.area_entry_awakening where user_id = '10000000-0000-4000-8000-000000000003';
  if v.ability_key <> 'pattern_sight' then raise exception 'Chosen reflection did not preserve its ability mapping.'; end if;
  if v.survey_answers <> '{"q1":"pattern","q3":"rebuild"}'::jsonb then raise exception 'Partial survey values changed.'; end if;
end;
$chosen$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
set local role authenticated;
do $invalid$
begin
  begin
    perform public.complete_area_awakening('{"q1":"invented"}'::jsonb, null);
    raise exception 'Invalid instinct answer was accepted.';
  exception when others then
    if sqlerrm = 'Invalid instinct answer was accepted.' then raise; end if;
  end;
  begin
    perform public.complete_area_awakening('{}'::jsonb, 'invented');
    raise exception 'Invalid reflection was accepted.';
  exception when others then
    if sqlerrm = 'Invalid reflection was accepted.' then raise; end if;
  end;
end;
$invalid$;
reset role;

do $final$
begin
  if exists (select 1 from private.area_entry_awakening where user_id = '10000000-0000-4000-8000-000000000004') then
    raise exception 'Invalid input created an awakening row.';
  end if;
  if exists (select 1 from public.profiles where area_class is not null) then
    raise exception 'Awakening changed a citizen class.';
  end if;
end;
$final$;

rollback;
