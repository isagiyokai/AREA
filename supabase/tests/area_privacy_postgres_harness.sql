-- Free PostgreSQL 17 harness for the independent AREA privacy patches.
-- This mirrors the Supabase RLS primitives used by the policy tests; it does
-- not connect to or modify the production project.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end;
$$;

create schema if not exists auth;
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
create table public.profiles (id uuid primary key, username text not null unique);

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

create table public.area_communities (
  id uuid primary key, name text not null, slug text not null unique,
  created_by uuid not null references public.profiles(id),
  access_mode text not null check (access_mode in ('open','approval','invite_only'))
);
create table public.area_community_members (
  community_id uuid not null references public.area_communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member', primary key (community_id,user_id)
);
create table public.posts (
  id uuid primary key, author_id uuid not null references public.profiles(id),
  content text not null, community_id uuid references public.area_communities(id) on delete set null
);
create table public.post_reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction_type text not null check (reaction_type in ('valid','cap','laugh','wahala','educated','na_lie')),
  primary key (post_id,user_id)
);
create table public.post_reposts (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (post_id,user_id)
);
create table public.area_events (
  id uuid primary key, title text not null, starts_at timestamptz not null,
  community_id uuid references public.area_communities(id) on delete set null,
  created_by uuid not null references public.profiles(id)
);
create table public.area_event_rsvps (
  event_id uuid not null references public.area_events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'going' check (status in ('going','interested')),
  primary key (event_id,user_id)
);

alter table public.area_communities enable row level security;
create policy "Communities are discoverable" on public.area_communities
for select to anon, authenticated using (true);
alter table public.area_community_members enable row level security;
create policy "Citizens read own membership" on public.area_community_members
for select to authenticated using (user_id = (select auth.uid()));
alter table public.posts enable row level security;
create policy "Posts follow community visibility" on public.posts
for select to anon, authenticated using (
  community_id is null or exists (
    select 1 from public.area_communities c
    where c.id = posts.community_id and (
      c.access_mode <> 'invite_only' or exists (
        select 1 from public.area_community_members cm
        where cm.community_id = c.id and cm.user_id = (select auth.uid())
      )
    )
  )
);
alter table public.post_reactions enable row level security;
create policy "Post reactions are publicly readable" on public.post_reactions
for select to anon, authenticated using (true);
alter table public.post_reposts enable row level security;
create policy "Post reposts are public" on public.post_reposts
for select to anon, authenticated using (true);
alter table public.area_events enable row level security;
create policy "AREA events are public" on public.area_events
for select to anon, authenticated using (true);
alter table public.area_event_rsvps enable row level security;
create policy "Citizens read own event RSVP" on public.area_event_rsvps
for select to authenticated using (user_id = (select auth.uid()));

grant select on public.area_communities, public.area_community_members,
  public.posts, public.post_reactions, public.post_reposts, public.area_events
to anon, authenticated;
grant select on public.area_event_rsvps to authenticated;

create or replace function public.get_area_event_counts()
returns table(event_id uuid, going_count bigint, interested_count bigint)
language sql stable security definer set search_path = ''
as $$
  select e.id,
    count(r.user_id) filter (where r.status = 'going')::bigint,
    count(r.user_id) filter (where r.status = 'interested')::bigint
  from public.area_events e
  left join public.area_event_rsvps r on r.event_id = e.id
  group by e.id;
$$;
grant execute on function public.get_area_event_counts() to anon, authenticated;
