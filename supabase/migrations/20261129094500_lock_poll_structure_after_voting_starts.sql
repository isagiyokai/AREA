-- Poll choices are fixed once voting begins, and authors cannot move
-- the closing time after creation through direct table updates.
begin;

drop policy if exists "Post authors add poll options" on public.poll_options;
create policy "Post authors add poll options before voting"
on public.poll_options
for insert
to authenticated
with check (
  exists (
    select 1
    from public.post_polls pp
    join public.posts p on p.id = pp.post_id
    where pp.id = poll_options.poll_id
      and p.author_id = (select auth.uid())
      and (pp.ends_at is null or pp.ends_at > now())
      and not exists (
        select 1 from public.poll_votes pv where pv.poll_id = pp.id
      )
  )
);

revoke update on table public.post_polls from authenticated;

commit;
