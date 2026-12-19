-- The push worker reads only notification metadata and the citizen's category preferences.
grant select on table public.notifications to service_role;
grant select on table public.area_notification_preferences to service_role;
