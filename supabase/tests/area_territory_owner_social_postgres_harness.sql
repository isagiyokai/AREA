-- Isolated PostgreSQL harness for the territory-owner social-access regression.
-- No production data or Supabase project is used by this test.
do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end;
$$;

create schema if not exists auth;
create schema if not exists private;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema auth, public to anon, authenticated;

create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create table public.profiles (
  id uuid primary key,
  area_entry_tier text
);
create table public.citizen_penances (
  user_id uuid not null,
  ends_at timestamptz not null
);
create table public.agbero_territories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  active boolean not null default true
);
create table public.agbero_memberships (
  id uuid primary key default gen_random_uuid(),
  citizen_id uuid not null references public.profiles(id),
  status text not null
);
create table public.area_communities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  created_by uuid not null references public.profiles(id),
  rules text not null default '',
  access_mode text not null default 'open' check (access_mode in ('open','approval','invite_only'))
);
create table public.area_community_members (
  community_id uuid not null references public.area_communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member',
  primary key (community_id,user_id)
);
create table public.area_community_bans (
  community_id uuid not null references public.area_communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  revoked_at timestamptz,
  expires_at timestamptz
);
create table public.area_community_invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  community_id uuid not null references public.area_communities(id) on delete cascade,
  expires_at timestamptz not null,
  max_uses integer not null,
  uses_count integer not null default 0,
  revoked_at timestamptz
);
create table public.area_community_join_requests (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.area_communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null default '',
  unique (community_id,user_id)
);
create table public.area_society_chat_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
alter table public.area_society_chat_messages enable row level security;
create policy "Citizens send society chat messages"
on public.area_society_chat_messages for insert to authenticated
with check (sender_id = (select auth.uid()));
create policy "Citizens read their own society chat messages"
on public.area_society_chat_messages for select to authenticated
using (sender_id = (select auth.uid()));
grant select on public.area_community_members, public.area_community_join_requests,
  public.area_community_invites, public.area_society_chat_messages to authenticated;
grant insert on public.area_society_chat_messages to authenticated;
