-- The entry grade is the first rank in the Lapo class ladder.
update public.area_entry_tiers
set grade_title='Hustler'
where tier_key='lapo_starter';

update public.profiles
set area_grade='Hustler', updated_at=now()
where area_entry_tier='lapo_starter'
  and area_grade='Lapo';
