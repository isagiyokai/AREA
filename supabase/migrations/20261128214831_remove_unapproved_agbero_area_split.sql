-- The previously proposed AREA share of Agbero stamp duty was not approved.
-- Keep all stamp duty proceeds with the territory owner unless the product owner
-- explicitly changes this setting later.
insert into public.area_economy_settings(setting_key,setting_value)
values('agbero_area_share_percent',0)
on conflict(setting_key) do update set setting_value=0;
