-- Preserve unequal class starting positions while making the activity advantage real.
-- The existing Gbas Gbos escalation limits remain class-scaled (2 / 4 / 6 / 8).
-- Daily callout capacity now also increases with entry tier.
update public.area_entry_tiers
set privileges = privileges || jsonb_build_object(
  'daily_callout_limit',
  case tier_key
    when 'slums_street_material' then 10
    when 'lapo_starter' then 12
    when 'lapo_senior_man' then 15
    when 'nepo_odogwu' then 20
    else coalesce((privileges->>'daily_callout_limit')::integer, 10)
  end
)
where tier_key in (
  'slums_street_material',
  'lapo_starter',
  'lapo_senior_man',
  'nepo_odogwu'
);
