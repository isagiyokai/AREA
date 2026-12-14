-- Independent privacy migration: community events and RSVP counts inherit
-- the same visibility model as community posts.
-- Standalone events and events in open/approval communities remain public.
-- Invite-only community events are visible to members and their creator.

drop policy if exists "AREA events are public" on public.area_events;
drop policy if exists "AREA events follow community visibility" on public.area_events;
create policy "AREA events follow community visibility"
on public.area_events
for select
to anon, authenticated
using (
  community_id is null
  or created_by = (select auth.uid())
  or exists (
    select 1
    from public.area_communities c
    where c.id = area_events.community_id
      and (
        c.access_mode <> 'invite_only'
        or exists (
          select 1
          from public.area_community_members cm
          where cm.community_id = c.id
            and cm.user_id = (select auth.uid())
        )
      )
  )
);

create or replace function public.get_area_event_counts()
returns table(event_id uuid, going_count bigint, interested_count bigint)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    e.id,
    count(r.user_id) filter (where r.status = 'going')::bigint,
    count(r.user_id) filter (where r.status = 'interested')::bigint
  from public.area_events e
  left join public.area_event_rsvps r on r.event_id = e.id
  where
    e.community_id is null
    or e.created_by = (select auth.uid())
    or exists (
      select 1
      from public.area_communities c
      where c.id = e.community_id
        and (
          c.access_mode <> 'invite_only'
          or exists (
            select 1
            from public.area_community_members cm
            where cm.community_id = c.id
              and cm.user_id = (select auth.uid())
          )
        )
    )
  group by e.id;
$function$;

revoke all on function public.get_area_event_counts() from public;
grant execute on function public.get_area_event_counts() to anon, authenticated;
