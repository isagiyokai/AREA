-- Use the citizen's configured entry tier allocation as the source of truth.
-- Keep first-roll wallet credits and idempotent roll responses aligned with
-- get_area_entry_state() and admin-configured starting AC.
create or replace function public.roll_area_entry_class()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_face integer;
  v_class text;
  v_grade text;
  v_tier text;
  v_starting_ac bigint;
  v_encounter private.area_entry_encounters;
  v_draw numeric;
  v_balance bigint;
begin
  if v_user is null then raise exception 'Sign in to roll your starting position.'; end if;

  select * into v_profile
  from public.profiles
  where id = v_user
  for update;

  if v_profile.id is null then raise exception 'Citizen profile not found.'; end if;

  if v_profile.area_entry_tier is not null then
    select * into v_encounter from private.area_entry_encounters where user_id = v_user;
    select coalesce(t.starting_ac,0) into v_starting_ac
    from public.area_entry_tiers t
    where t.tier_key = v_profile.area_entry_tier;
    v_starting_ac := coalesce(v_starting_ac,0);
    return jsonb_build_object(
      'already_rolled',true,
      'area_class',v_profile.area_class,
      'area_grade',v_profile.area_grade,
      'entry_tier',v_profile.area_entry_tier,
      'starting_ac',v_starting_ac,
      'encounter',case when v_encounter.user_id is null then null else jsonb_build_object(
        'reward_ac',v_encounter.reward_ac,'title',v_encounter.title,'description',v_encounter.description
      ) end
    );
  end if;

  if not exists (select 1 from private.area_entry_awakening a where a.user_id = v_user) then
    raise exception 'Complete your awakening before rolling.';
  end if;

  -- A single fair six-sided roll: 1–2 Slums, 3–4 Lapo, 5–6 Nepo.
  -- The survey and innate ability are deliberately not consulted here.
  v_face := floor(random() * 6)::integer + 1;

  if v_face <= 2 then
    v_class := 'slums';
    v_grade := 'Street Rookie';
    v_tier := 'slums_street_material';
  elsif v_face <= 4 then
    v_class := 'lapo';
    v_grade := 'Hustler';
    v_tier := 'lapo_starter';
  else
    v_class := 'nepo';
    v_grade := 'Baby';
    v_tier := 'nepo_odogwu';
  end if;

  select coalesce(t.starting_ac,0) into v_starting_ac
  from public.area_entry_tiers t
  where t.tier_key = v_tier;
  if not found then raise exception 'The selected AREA entry tier is unavailable.'; end if;

  update public.profiles
  set area_class = v_class,
      area_grade = v_grade,
      area_entry_tier = v_tier,
      updated_at = now()
  where id = v_user;

  insert into private.wallet_accounts(user_id,balance_ac)
  values(v_user,0)
  on conflict(user_id) do nothing;

  if v_starting_ac > 0 then
    update private.wallet_accounts
    set balance_ac = balance_ac + v_starting_ac,
        updated_at = now()
    where user_id = v_user;

    insert into private.ac_ledger(to_user_id,amount_ac,transaction_type,note)
    values(v_user,v_starting_ac,'bonus','Free class starting allocation · '||v_class);
  end if;

  if v_class = 'slums' then
    -- Same odds for every Slums citizen; the outcome is independent of survey and ability.
    v_draw := random();
    if v_draw < 0.80 then
      insert into private.area_entry_encounters(user_id,encounter_key,reward_ac,title,description)
      values(v_user,'small_change',5,'A little change','A passer-by leaves a few notes in your hand. It is not much, but it is yours.')
      returning * into v_encounter;
    elsif v_draw < 0.95 then
      insert into private.area_entry_encounters(user_id,encounter_key,reward_ac,title,description)
      values(v_user,'returned_favour',500,'A returned favour','A stranger settles a favour meant for someone else. You leave with something useful.')
      returning * into v_encounter;
    else
      insert into private.area_entry_encounters(user_id,encounter_key,reward_ac,title,description)
      values(v_user,'unexpected_opening',1000,'An unexpected opening','A brief encounter turns into a real head start. Someone decides to back your first move.')
      returning * into v_encounter;
    end if;

    update private.wallet_accounts
    set balance_ac = balance_ac + v_encounter.reward_ac,
        updated_at = now()
    where user_id = v_user;

    insert into private.ac_ledger(to_user_id,amount_ac,transaction_type,note,reference_id)
    values(v_user,v_encounter.reward_ac,'reward','First-day Slums encounter · '||v_encounter.encounter_key,v_encounter.user_id);
  end if;

  select balance_ac into v_balance
  from private.wallet_accounts
  where user_id = v_user;

  return jsonb_build_object(
    'already_rolled',false,
    'dice_face',v_face,
    'area_class',v_class,
    'area_grade',v_grade,
    'entry_tier',v_tier,
    'starting_ac',v_starting_ac,
    'wallet_balance_ac',coalesce(v_balance,0),
    'encounter',case when v_encounter.user_id is null then null else jsonb_build_object(
      'reward_ac',v_encounter.reward_ac,'title',v_encounter.title,'description',v_encounter.description
    ) end
  );
end;
$function$;
revoke all on function public.roll_area_entry_class() from public, anon;
grant execute on function public.roll_area_entry_class() to authenticated;
