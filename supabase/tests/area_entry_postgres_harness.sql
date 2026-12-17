do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated;
  end if;
end
$roles$;

create schema if not exists auth;
create schema if not exists private;

create or replace function auth.uid()
returns uuid
language sql
stable
as $function$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$function$;

create table public.profiles (
  id uuid primary key,
  area_class text
);

create table private.area_entry_awakening (
  user_id uuid primary key,
  survey_answers jsonb not null,
  reflection_key text not null check (reflection_key in ('will', 'knowledge', 'people', 'change')),
  ability_key text not null,
  ability_name text not null,
  ability_description text not null,
  created_at timestamptz not null default now()
);

grant usage on schema public, auth to authenticated;
grant execute on function auth.uid() to authenticated;
