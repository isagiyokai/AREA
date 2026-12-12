create table if not exists private.area_admin_recovery (
  reserved_username text primary key check (reserved_username = 'mrrobot'),
  code_hash text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table private.area_admin_recovery enable row level security;
revoke all on table private.area_admin_recovery from public, anon, authenticated;

create or replace function private.handle_new_area_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  requested_username text;
  recovery_code text;
  expected_hash text;
begin
  requested_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if requested_username !~ '^[a-z0-9_]{3,24}$' then
    requested_username := 'citizen_' || substr(replace(new.id::text, '-', ''), 1, 10);
  end if;

  if exists (select 1 from public.profiles p where p.username = requested_username) then
    if requested_username = 'mrrobot' then
      raise exception 'The AREA owner username is reserved for its verified recovery.';
    end if;
    requested_username := 'citizen_' || substr(md5(new.id::text || clock_timestamp()::text), 1, 16);
  end if;

  if requested_username = 'mrrobot' then
    recovery_code := coalesce(new.raw_user_meta_data ->> 'admin_recovery_code','');
    select r.code_hash into expected_hash
    from private.area_admin_recovery r
    where r.reserved_username = 'mrrobot'
      and r.consumed_at is null
      and r.expires_at > now()
    for update;

    if expected_hash is null
       or encode(extensions.digest(recovery_code,'sha256'),'hex') <> expected_hash then
      raise exception 'The AREA owner recovery code is invalid or expired.';
    end if;
  end if;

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

  if requested_username = 'mrrobot' then
    insert into private.area_admins(user_id) values(new.id)
    on conflict(user_id) do nothing;

    update private.area_admin_recovery
    set consumed_at = now()
    where reserved_username = 'mrrobot' and consumed_at is null;

    update auth.users
    set raw_user_meta_data = coalesce(raw_user_meta_data,'{}'::jsonb) - 'admin_recovery_code'
    where id = new.id;
  end if;

  return new;
end;
$function$;