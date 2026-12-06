create table if not exists private.area_waitlist (
 id uuid primary key default gen_random_uuid(),
 display_name text not null,
 requested_username text not null,
 email text not null unique,
 status text not null default 'waiting' check(status in ('waiting','contacted','admitted','closed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table private.area_waitlist enable row level security;
revoke all on private.area_waitlist from public,anon,authenticated;
insert into public.area_economy_settings(setting_key,setting_value) values('max_registered_users',0) on conflict(setting_key) do nothing;

create or replace function private.enforce_area_signup_capacity()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare v_max bigint; v_count bigint;
begin
 if coalesce(new.is_anonymous,false) then return new; end if;
 perform pg_advisory_xact_lock(741258,963852);
 select setting_value into v_max from public.area_economy_settings where setting_key='max_registered_users';
 if coalesce(v_max,0)<=0 then return new; end if;
 select count(*) into v_count from public.profiles;
 if v_count>=v_max then raise exception using errcode='P0001',message='AREA_SIGNUP_CAPACITY_REACHED'; end if;
 return new;
end;
$function$;
drop trigger if exists enforce_area_signup_capacity on auth.users;
create trigger enforce_area_signup_capacity before insert on auth.users for each row execute function private.enforce_area_signup_capacity();

create or replace function public.get_area_signup_status()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_max bigint; v_count bigint;
begin
 select setting_value into v_max from public.area_economy_settings where setting_key='max_registered_users';
 select count(*) into v_count from public.profiles;
 return jsonb_build_object('signup_open',coalesce(v_max,0)<=0 or v_count<v_max,'registered_users',v_count,'max_users',coalesce(v_max,0));
end;
$function$;
revoke all on function public.get_area_signup_status() from public;
grant execute on function public.get_area_signup_status() to anon,authenticated;

create or replace function public.submit_area_waitlist(p_display_name text,p_username text,p_email text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_max bigint; v_count bigint; v_id uuid; v_created_at timestamptz; v_position bigint;
begin
 if nullif(trim(p_display_name),'') is null or length(trim(p_display_name))>40 then raise exception 'Enter a display name of 1–40 characters.'; end if;
 if lower(trim(p_username)) !~ '^[a-z0-9_]{3,24}$' then raise exception 'Username must be 3–24 letters, numbers or underscores.'; end if;
 if lower(trim(p_email)) !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or length(trim(p_email))>254 then raise exception 'Enter a valid email address.'; end if;
 perform pg_advisory_xact_lock(741258,963852);
 select setting_value into v_max from public.area_economy_settings where setting_key='max_registered_users';
 select count(*) into v_count from public.profiles;
 if coalesce(v_max,0)<=0 or v_count<v_max then return jsonb_build_object('status','signup_open'); end if;
 insert into private.area_waitlist(display_name,requested_username,email)
 values(trim(p_display_name),lower(trim(p_username)),lower(trim(p_email)))
 on conflict(email) do update set display_name=excluded.display_name,requested_username=excluded.requested_username,updated_at=now()
 where private.area_waitlist.status='waiting'
 returning id,created_at into v_id,v_created_at;
 if v_id is null then select id,created_at into v_id,v_created_at from private.area_waitlist where email=lower(trim(p_email)); end if;
 select count(*) into v_position from private.area_waitlist where status='waiting' and created_at<=v_created_at;
 return jsonb_build_object('status','waiting','queue_position',v_position);
end;
$function$;
revoke all on function public.submit_area_waitlist(text,text,text) from public;
grant execute on function public.submit_area_waitlist(text,text,text) to anon,authenticated;

create or replace function public.admin_get_area_waitlist()
returns table(id uuid,display_name text,requested_username text,email text,status text,created_at timestamptz,queue_position bigint)
language plpgsql security definer set search_path=''
as $function$
begin
 if not public.is_area_admin() then raise exception 'Owner access required.'; end if;
 return query select w.id,w.display_name,w.requested_username,w.email,w.status,w.created_at,row_number() over(order by w.created_at,w.id)
 from private.area_waitlist w where w.status='waiting' order by w.created_at,w.id;
end;
$function$;
revoke all on function public.admin_get_area_waitlist() from public,anon;
grant execute on function public.admin_get_area_waitlist() to authenticated;

create or replace function public.admin_set_area_signup_capacity(p_max_users bigint)
returns void language plpgsql security definer set search_path=''
as $function$
begin
 if not public.is_area_admin() then raise exception 'Owner access required.'; end if;
 if p_max_users<0 or p_max_users>10000000 then raise exception 'Capacity must be between 0 and 10,000,000. Use 0 for unlimited.'; end if;
 insert into public.area_economy_settings(setting_key,setting_value) values('max_registered_users',p_max_users)
 on conflict(setting_key) do update set setting_value=excluded.setting_value,updated_at=now();
end;
$function$;
revoke all on function public.admin_set_area_signup_capacity(bigint) from public,anon;
grant execute on function public.admin_set_area_signup_capacity(bigint) to authenticated;
