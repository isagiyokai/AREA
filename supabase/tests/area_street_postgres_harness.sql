-- Free PostgreSQL 17 harness for AREA's entry-resume and Street RPC migrations.
-- This validates SQL migrations and core RLS/transaction semantics in an
-- isolated local database; it does not emulate every Supabase service.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end;
$$;

create schema if not exists auth;
create schema if not exists private;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;

create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create table auth.users (
  id uuid primary key, aud text, role text, email text unique,
  encrypted_password text, email_confirmed_at timestamptz,
  raw_app_meta_data jsonb not null default '{}'::jsonb,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.profiles (
  id uuid primary key,
  username text not null unique,
  area_entry_tier text,
  area_class text,
  area_grade text
);
create or replace function auth.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'username', new.id::text));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function auth.handle_new_user();

create table public.area_entry_tiers (
  tier_key text primary key,
  starting_ac bigint not null
);
create table private.area_entry_awakening (
  user_id uuid primary key,
  ability_key text not null,
  ability_name text not null,
  ability_description text not null
);
create table private.area_entry_encounters (
  user_id uuid primary key,
  reward_ac bigint not null,
  title text not null,
  description text not null
);
create table private.area_admins (user_id uuid primary key);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id),
  content text not null,
  community_id uuid
);
alter table public.posts enable row level security;
create policy "Citizens read own posts" on public.posts
for select to authenticated using (author_id = (select auth.uid()));
create policy "Citizens create own posts" on public.posts
for insert to authenticated with check (author_id = (select auth.uid()));
grant select, insert on public.posts to authenticated;

create table public.post_polls (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.posts(id) on delete cascade,
  ends_at timestamptz
);
alter table public.post_polls enable row level security;
create policy "Citizens read own polls" on public.post_polls
for select to authenticated using (
  exists (select 1 from public.posts p where p.id = post_polls.post_id and p.author_id = (select auth.uid()))
);
create policy "Citizens create own polls" on public.post_polls
for insert to authenticated with check (
  exists (select 1 from public.posts p where p.id = post_polls.post_id and p.author_id = (select auth.uid()))
);
grant select, insert on public.post_polls to authenticated;

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.post_polls(id) on delete cascade,
  option_text text not null,
  position integer not null
);
alter table public.poll_options enable row level security;
create policy "Citizens read own poll options" on public.poll_options
for select to authenticated using (
  exists (
    select 1 from public.post_polls pp join public.posts p on p.id = pp.post_id
    where pp.id = poll_options.poll_id and p.author_id = (select auth.uid())
  )
);
create policy "Citizens create own poll options" on public.poll_options
for insert to authenticated with check (
  exists (
    select 1 from public.post_polls pp join public.posts p on p.id = pp.post_id
    where pp.id = poll_options.poll_id and p.author_id = (select auth.uid())
  )
);
grant select, insert on public.poll_options to authenticated;

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  content text not null
);
alter table public.replies enable row level security;
create policy "Citizens read own replies" on public.replies
for select to authenticated using (author_id = (select auth.uid()));
create policy "Citizens create own replies" on public.replies
for insert to authenticated with check (author_id = (select auth.uid()));
grant select on public.replies to authenticated;
grant insert (post_id, author_id, content) on public.replies to authenticated;
