alter table public.profiles alter column area_class drop default;

update public.area_entry_tiers
set grade_title = case tier_key
  when 'slums_street_material' then 'Street Rookie'
  when 'lapo_starter' then 'Hustler'
  when 'nepo_odogwu' then 'Baby'
  else grade_title
end,
price_ngn = case
  when tier_key in ('slums_street_material','lapo_starter','nepo_odogwu') then 0
  else price_ngn
end,
starting_ac = case tier_key
  when 'slums_street_material' then 0
  when 'lapo_starter' then 5000
  when 'nepo_odogwu' then 25000
  else starting_ac
end,
active = case when tier_key = 'lapo_senior_man' then false else active end
where tier_key in ('slums_street_material','lapo_starter','nepo_odogwu','lapo_senior_man');

create table if not exists private.area_entry_awakening (
  user_id uuid primary key references auth.users(id) on delete cascade,
  survey_answers jsonb not null,
  reflection_key text not null check (reflection_key in ('will','knowledge','people','change')),
  ability_key text not null,
  ability_name text not null,
  ability_description text not null,
  created_at timestamptz not null default now()
);

create table if not exists private.area_entry_encounters (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encounter_key text not null,
  reward_ac bigint not null check (reward_ac in (5,500,1000)),
  title text not null,
  description text not null,
  created_at timestamptz not null default now()
);

alter table private.area_entry_awakening enable row level security;
alter table private.area_entry_encounters enable row level security;
revoke all on table private.area_entry_awakening from public, anon, authenticated;
revoke all on table private.area_entry_encounters from public, anon, authenticated;

create or replace function public.complete_area_awakening(p_survey jsonb, p_reflection_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_awakening private.area_entry_awakening;
  v_name text;
  v_key text;
  v_description text;
begin
  if v_user is null then raise exception 'Sign in to complete your entry.'; end if;
  if jsonb_typeof(p_survey) <> 'object'
     or coalesce(p_survey->>'q1','') not in ('move','observe','pattern')
     or coalesce(p_survey->>'q2','') not in ('lead','connect','route')
     or coalesce(p_survey->>'q3','') not in ('protect','understand','rebuild') then
    raise exception 'Complete the three instinct questions first.';
  end if;
  if coalesce(p_reflection_key,'') not in ('will','knowledge','people','change') then
    raise exception 'Choose the answer that feels closest to you.';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_user) then
    raise exception 'Citizen profile not found.';
  end if;

  select * into v_awakening
  from private.area_entry_awakening
  where user_id = v_user;

  if v_awakening.user_id is not null then
    return jsonb_build_object(
      'ability_key',v_awakening.ability_key,
      'ability_name',v_awakening.ability_name,
      'ability_description',v_awakening.ability_description,
      'created_at',v_awakening.created_at
    );
  end if;

  case p_reflection_key
    when 'will' then
      v_key := 'iron_will';
      v_name := 'Iron Will';
      v_description := 'Pressure does not easily move you. Your strength is persistence when the easy route disappears.';
    when 'knowledge' then
      v_key := 'pattern_sight';
      v_name := 'Pattern Sight';
      v_description := 'You notice connections others overlook. Your strength is understanding what is really happening.';
    when 'people' then
      v_key := 'human_thread';
      v_name := 'Human Thread';
      v_description := 'You recognise the value of people and trust. Your strength grows through meaningful connection.';
    when 'change' then
      v_key := 'adaptation';
      v_name := 'Adaptation';
      v_description := 'You can change shape without losing yourself. Your strength is finding another way forward.';
  end case;

  insert into private.area_entry_awakening
    (user_id,survey_answers,reflection_key,ability_key,ability_name,ability_description)
  values
    (v_user,p_survey,p_reflection_key,v_key,v_name,v_description);

  return jsonb_build_object(
    'ability_key',v_key,
    'ability_name',v_name,
    'ability_description',v_description
  );
end;
$function$;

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
    return jsonb_build_object(
      'already_rolled',true,
      'area_class',v_profile.area_class,
      'area_grade',v_profile.area_grade,
      'entry_tier',v_profile.area_entry_tier,
      'starting_ac',case v_profile.area_class when 'lapo' then 5000 when 'nepo' then 25000 else 0 end,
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
    v_starting_ac := 0;
  elsif v_face <= 4 then
    v_class := 'lapo';
    v_grade := 'Hustler';
    v_tier := 'lapo_starter';
    v_starting_ac := 5000;
  else
    v_class := 'nepo';
    v_grade := 'Baby';
    v_tier := 'nepo_odogwu';
    v_starting_ac := 25000;
  end if;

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

revoke all on function public.complete_area_awakening(jsonb,text) from public;
revoke all on function public.roll_area_entry_class() from public;
revoke all on function public.select_free_slums_entry() from public, anon, authenticated;
grant execute on function public.complete_area_awakening(jsonb,text) to authenticated;
grant execute on function public.roll_area_entry_class() to authenticated;
