create or replace function public.submit_area_waitlist(
  p_display_name text,
  p_username text,
  p_email text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_max bigint;
  v_count bigint;
  v_id uuid;
  v_created_at timestamptz;
begin
  if nullif(trim(p_display_name), '') is null
     or length(trim(p_display_name)) > 40 then
    raise exception 'Enter a display name of 1–40 characters.';
  end if;
  if lower(trim(p_username)) !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'Username must be 3–24 letters, numbers or underscores.';
  end if;
  if lower(trim(p_email)) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     or length(trim(p_email)) > 254 then
    raise exception 'Enter a valid email address.';
  end if;

  perform pg_advisory_xact_lock(741258, 963852);

  select s.setting_value into v_max
  from public.area_economy_settings s
  where s.setting_key = 'max_registered_users';
  select count(*) into v_count from public.profiles;

  if coalesce(v_max, 0) <= 0 or v_count < v_max then
    return jsonb_build_object('status', 'signup_open');
  end if;

  insert into private.area_waitlist(display_name, requested_username, email)
  values (trim(p_display_name), lower(trim(p_username)), lower(trim(p_email)))
  on conflict (email) do update
    set display_name = excluded.display_name,
        requested_username = excluded.requested_username,
        updated_at = now()
    where private.area_waitlist.status = 'waiting'
  returning id, created_at into v_id, v_created_at;

  if v_id is null then
    select w.id, w.created_at into v_id, v_created_at
    from private.area_waitlist w
    where w.email = lower(trim(p_email));
  end if;

  return jsonb_build_object('status', 'waiting');
end;
$function$;

revoke all on function public.submit_area_waitlist(text, text, text) from public;
grant execute on function public.submit_area_waitlist(text, text, text) to anon, authenticated;
