create or replace function private.handle_new_area_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
begin
  requested_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if requested_username !~ '^[a-z0-9_]{3,24}$' then
    requested_username := 'citizen_' || substr(replace(new.id::text, '-', ''), 1, 10);
  end if;

  while exists (select 1 from public.profiles p where p.username = requested_username) loop
    requested_username := 'citizen_' || substr(md5(new.id::text || clock_timestamp()::text), 1, 16);
  end loop;

  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    requested_username,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 40), ''), 'AREA Citizen')
  )
  on conflict (id) do nothing;

  insert into private.wallet_accounts (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_area_user() from public, anon, authenticated;
