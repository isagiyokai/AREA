-- Keep private-community social metadata behind the same post visibility rules.
drop policy if exists "Post reactions are publicly readable" on public.post_reactions;
create policy "Post reactions follow post visibility"
on public.post_reactions for select to anon, authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = post_reactions.post_id
  )
);

drop policy if exists "Post reposts are public" on public.post_reposts;
create policy "Post reposts follow post visibility"
on public.post_reposts for select to anon, authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = post_reposts.post_id
  )
);

-- Poll publishing is one transaction. SECURITY INVOKER preserves the caller's
-- existing post INSERT policy (penance, territory and community membership).
create or replace function public.publish_area_poll(
  p_content text,
  p_options text[],
  p_ends_at timestamptz default null,
  p_community_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_post_id uuid;
  v_poll_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in to publish a poll.';
  end if;
  if p_content is null or length(btrim(p_content)) < 1 or length(p_content) > 500 then
    raise exception 'Poll text must be between 1 and 500 characters.';
  end if;
  if p_options is null or cardinality(p_options) < 2 or cardinality(p_options) > 4 then
    raise exception 'A poll needs 2 to 4 options.';
  end if;
  if exists (
    select 1 from unnest(p_options) as option_text
    where option_text is null or length(btrim(option_text)) < 1 or length(btrim(option_text)) > 80
  ) then
    raise exception 'Each poll option must contain 1 to 80 characters.';
  end if;
  if (
    select count(distinct lower(btrim(option_text))) from unnest(p_options) as option_text
  ) <> cardinality(p_options) then
    raise exception 'Poll options must be different.';
  end if;
  if p_ends_at is not null and p_ends_at <= now() then
    raise exception 'Poll closing time must be in the future.';
  end if;

  insert into public.posts (author_id, content, community_id)
  values (v_user, btrim(p_content), p_community_id)
  returning id into v_post_id;

  insert into public.post_polls (post_id, ends_at)
  values (v_post_id, p_ends_at)
  returning id into v_poll_id;

  insert into public.poll_options (poll_id, option_text, position)
  select v_poll_id, btrim(option_text), ordinality::integer - 1
  from unnest(p_options) with ordinality as options(option_text, ordinality);

  return v_post_id;
end;
$function$;

revoke all on function public.publish_area_poll(text, text[], timestamptz, uuid) from public, anon;
grant execute on function public.publish_area_poll(text, text[], timestamptz, uuid) to authenticated;
