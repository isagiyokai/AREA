do $roles$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end
$roles$;

create table public.posts (
  id uuid primary key,
  community_id uuid,
  community_hidden_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.replies (
  id uuid primary key,
  post_id uuid not null,
  community_hidden_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.post_reactions (
  id uuid primary key,
  post_id uuid not null,
  created_at timestamptz not null default now()
);

alter table public.posts enable row level security;
alter table public.replies enable row level security;
alter table public.post_reactions enable row level security;

create policy street_pulse_public_posts
on public.posts for select to anon, authenticated
using (community_id is null and community_hidden_at is null);

create policy street_pulse_visible_replies
on public.replies for select to anon, authenticated
using (
  community_hidden_at is null
  and exists (select 1 from public.posts p where p.id = replies.post_id)
);

create policy street_pulse_visible_reactions
on public.post_reactions for select to anon, authenticated
using (
  exists (select 1 from public.posts p where p.id = post_reactions.post_id)
);

grant usage on schema public to anon, authenticated;
grant select on public.posts, public.replies, public.post_reactions to anon, authenticated;
