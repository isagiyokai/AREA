-- Independent privacy migration: social metadata follows parent-post visibility.
-- Generated with the official Supabase CLI and tested on isolated PostgreSQL 17.

drop policy if exists "Post reactions are publicly readable" on public.post_reactions;
drop policy if exists "Post reactions follow post visibility" on public.post_reactions;
create policy "Post reactions follow post visibility"
on public.post_reactions
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.posts p
    where p.id = post_reactions.post_id
  )
);

drop policy if exists "Post reposts are public" on public.post_reposts;
drop policy if exists "Post reposts follow post visibility" on public.post_reposts;
create policy "Post reposts follow post visibility"
on public.post_reposts
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.posts p
    where p.id = post_reposts.post_id
  )
);
