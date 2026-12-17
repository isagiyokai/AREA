create or replace function public.complete_area_awakening(p_survey jsonb, p_reflection_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_awakening private.area_entry_awakening;
  v_survey jsonb;
  v_reflection_key text;
  v_name text;
  v_key text;
  v_description text;
begin
  if v_user is null then
    raise exception 'Sign in to complete your entry.';
  end if;

  v_survey := coalesce(p_survey, '{}'::jsonb);
  if jsonb_typeof(v_survey) <> 'object' then
    raise exception 'Survey answers must be an object.';
  end if;
  if (v_survey - 'q1' - 'q2' - 'q3') <> '{}'::jsonb then
    raise exception 'The survey contains an unknown question.';
  end if;
  if v_survey ? 'q1' and coalesce(v_survey->>'q1', '') not in ('move', 'observe', 'pattern') then
    raise exception 'Invalid answer for instinct question one.';
  end if;
  if v_survey ? 'q2' and coalesce(v_survey->>'q2', '') not in ('lead', 'connect', 'route') then
    raise exception 'Invalid answer for instinct question two.';
  end if;
  if v_survey ? 'q3' and coalesce(v_survey->>'q3', '') not in ('protect', 'understand', 'rebuild') then
    raise exception 'Invalid answer for instinct question three.';
  end if;
  if p_reflection_key is not null and p_reflection_key not in ('will', 'knowledge', 'people', 'change') then
    raise exception 'Invalid reflection choice.';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_user) then
    raise exception 'Citizen profile not found.';
  end if;

  select * into v_awakening
  from private.area_entry_awakening
  where user_id = v_user;

  if v_awakening.user_id is not null then
    return jsonb_build_object(
      'ability_key', v_awakening.ability_key,
      'ability_name', v_awakening.ability_name,
      'ability_description', v_awakening.ability_description,
      'created_at', v_awakening.created_at
    );
  end if;

  -- Skipping reflection assigns an innate ability randomly; survey answers never affect class odds.
  v_reflection_key := p_reflection_key;
  if v_reflection_key is null then
    v_reflection_key := (array['will', 'knowledge', 'people', 'change'])[floor(random() * 4)::integer + 1];
  end if;

  case v_reflection_key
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
    (user_id, survey_answers, reflection_key, ability_key, ability_name, ability_description)
  values
    (v_user, v_survey, v_reflection_key, v_key, v_name, v_description)
  on conflict (user_id) do nothing
  returning * into v_awakening;

  -- A simultaneous retry returns the first durable result instead of failing on the unique key.
  if v_awakening.user_id is null then
    select * into v_awakening
    from private.area_entry_awakening
    where user_id = v_user;
  end if;

  return jsonb_build_object(
    'ability_key', v_awakening.ability_key,
    'ability_name', v_awakening.ability_name,
    'ability_description', v_awakening.ability_description,
    'created_at', v_awakening.created_at
  );
end;
$function$;

revoke all on function public.complete_area_awakening(jsonb, text) from public;
revoke all on function public.complete_area_awakening(jsonb, text) from anon;
grant execute on function public.complete_area_awakening(jsonb, text) to authenticated;
