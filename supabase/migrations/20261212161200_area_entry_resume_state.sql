-- Resume a citizen's first-session journey from server-authoritative state.
-- The private ability remains visible only to its owner through this authenticated RPC.
create or replace function public.get_area_entry_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_awakening private.area_entry_awakening;
  v_encounter private.area_entry_encounters;
  v_starting_ac bigint := 0;
begin
  if v_user is null then
    raise exception 'Sign in to resume your entry.';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_user;

  if v_profile.id is null then
    raise exception 'Citizen profile not found.';
  end if;

  select * into v_awakening
  from private.area_entry_awakening
  where user_id = v_user;

  select * into v_encounter
  from private.area_entry_encounters
  where user_id = v_user;

  if v_profile.area_entry_tier is not null then
    select coalesce(t.starting_ac, 0) into v_starting_ac
    from public.area_entry_tiers t
    where t.tier_key = v_profile.area_entry_tier;
    v_starting_ac := coalesce(v_starting_ac, 0);
  end if;

  return jsonb_build_object(
    'awakening',
    case when v_awakening.user_id is null then null else jsonb_build_object(
      'ability_key', v_awakening.ability_key,
      'ability_name', v_awakening.ability_name,
      'ability_description', v_awakening.ability_description
    ) end,
    'roll',
    case when v_profile.area_entry_tier is null then null else jsonb_build_object(
      'already_rolled', true,
      'area_class', v_profile.area_class,
      'area_grade', v_profile.area_grade,
      'entry_tier', v_profile.area_entry_tier,
      'starting_ac', v_starting_ac,
      'encounter', case when v_encounter.user_id is null then null else jsonb_build_object(
        'reward_ac', v_encounter.reward_ac,
        'title', v_encounter.title,
        'description', v_encounter.description
      ) end
    ) end
  );
end;
$function$;

revoke all on function public.get_area_entry_state() from public, anon;
grant execute on function public.get_area_entry_state() to authenticated;
