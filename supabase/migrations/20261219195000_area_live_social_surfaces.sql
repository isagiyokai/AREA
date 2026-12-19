-- A deliberately small, privacy-filtered window into current public Gbas Gbos exchanges.
create or replace function public.get_area_active_arguments()
returns table(
  challenge_id uuid,
  post_id uuid,
  content text,
  challenge_status text,
  intensity smallint,
  created_at timestamptz,
  author_username text,
  author_display_name text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    ac.id,
    p.id,
    left(p.content, 180),
    ac.status,
    ac.intensity,
    ac.created_at,
    author.username,
    author.display_name
  from public.argument_challenges ac
  join public.posts p on p.id = ac.post_id
  join public.profiles author on author.id = p.author_id
  where ac.status in ('pending','active')
    and ac.expires_at > now()
    and p.community_id is null
    and p.community_hidden_at is null
    and not exists (
      select 1 from public.user_blocks b
      where b.user_id = auth.uid()
        and b.blocked_user_id in (p.author_id, ac.challenger_id, ac.challenged_id)
    )
  order by ac.created_at desc
  limit 3;
$function$;
revoke all on function public.get_area_active_arguments() from public;
grant execute on function public.get_area_active_arguments() to anon, authenticated;
