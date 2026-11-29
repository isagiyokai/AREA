-- No application or policy references this helper. Do not expose an
-- arbitrary-user admin membership oracle through the authenticated API.
revoke execute on function public.is_area_admin_profile(uuid) from authenticated;
