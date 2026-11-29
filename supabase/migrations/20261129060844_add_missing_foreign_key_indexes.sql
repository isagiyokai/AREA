-- Cover previously unindexed foreign keys used by joins and lookups.
create index if not exists area_territory_charter_applications_reviewed_by_idx
  on public.area_territory_charter_applications(reviewed_by);
create index if not exists area_territory_charter_applications_territory_id_idx
  on public.area_territory_charter_applications(territory_id);
create index if not exists citizen_comeback_awards_case_id_idx
  on public.citizen_comeback_awards(case_id);
create index if not exists citizen_introductions_introduced_id_idx
  on public.citizen_introductions(introduced_id);
create index if not exists poll_votes_option_poll_idx
  on public.poll_votes(option_id,poll_id);
create index if not exists profiles_area_entry_tier_idx
  on public.profiles(area_entry_tier);
