-- Run only on the disposable PostgreSQL 17 CI harness or a disposable Supabase preview branch, after applying:
--   generated *_area_private_social_reads.sql migration
--   generated *_area_private_event_reads.sql migration
-- This script creates temporary fixture users and data inside one transaction,
-- tests anon/member/non-member/event-creator access, then rolls everything back.

begin;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'privacy-creator@example.invalid', '', now(), '{}'::jsonb, '{"username":"privacy_creator"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'privacy-member@example.invalid', '', now(), '{}'::jsonb, '{"username":"privacy_member"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'privacy-outsider@example.invalid', '', now(), '{}'::jsonb, '{"username":"privacy_outsider"}'::jsonb, now(), now());

insert into public.area_communities (id, name, slug, created_by, access_mode)
values
  ('20000000-0000-4000-8000-000000000001', 'Privacy Invite Test', 'privacy-invite-test', '10000000-0000-4000-8000-000000000001', 'invite_only'),
  ('20000000-0000-4000-8000-000000000002', 'Privacy Open Test', 'privacy-open-test', '10000000-0000-4000-8000-000000000001', 'open');

insert into public.area_community_members (community_id, user_id, role)
values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'member');

alter table public.posts disable trigger user;

insert into public.posts (id, author_id, content, community_id)
values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Privacy test public post', null),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Privacy test invite-only post', '20000000-0000-4000-8000-000000000001');

alter table public.posts enable trigger user;

insert into public.post_reactions (post_id, user_id, reaction_type)
values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'valid'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 'cap');

insert into public.post_reposts (post_id, user_id)
values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003');

insert into public.area_events (id, title, starts_at, community_id, created_by)
values
  ('40000000-0000-4000-8000-000000000001', 'Standalone privacy event', now() + interval '7 days', null, '10000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', 'Open community privacy event', now() + interval '7 days', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000003', 'Invite-only privacy event', now() + interval '7 days', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');

insert into public.area_event_rsvps (event_id, user_id, status)
values
  ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'going'),
  ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'interested'),
  ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'going');

-- Anonymous visitors: public post metadata and public events only.
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  if (select count(*) from public.post_reactions where post_id = '30000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'anon should see reaction metadata for a public post';
  end if;
  if (select count(*) from public.post_reposts where post_id = '30000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'anon should see repost metadata for a public post';
  end if;
  if (select count(*) from public.post_reactions where post_id = '30000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'anon must not see reaction metadata for an invite-only post';
  end if;
  if (select count(*) from public.post_reposts where post_id = '30000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'anon must not see repost metadata for an invite-only post';
  end if;
  if (select count(*) from public.area_events where id = '40000000-0000-4000-8000-000000000003') <> 0 then
    raise exception 'anon must not see invite-only event details';
  end if;
  if (select count(*) from public.area_events where id in ('40000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002')) <> 2 then
    raise exception 'anon should see standalone and open-community events';
  end if;
  if (select count(*) from public.get_area_event_counts() where event_id = '40000000-0000-4000-8000-000000000001') <> 1
     or (select count(*) from public.get_area_event_counts() where event_id = '40000000-0000-4000-8000-000000000002') <> 1 then
    raise exception 'anon should receive aggregates for standalone and open-community events';
  end if;
  if (select count(*) from public.get_area_event_counts() where event_id = '40000000-0000-4000-8000-000000000003') <> 0 then
    raise exception 'anon must not receive invite-only RSVP aggregates';
  end if;
  if has_table_privilege(current_user, 'public.area_event_rsvps', 'select') then
    raise exception 'anon must not have direct SELECT privilege on RSVP rows';
  end if;
end;
$$;
reset role;

-- Community member: may read the invite-only post/event and its aggregate,
-- but may read only their own individual RSVP row.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $$
begin
  if (select count(*) from public.post_reactions where post_id = '30000000-0000-4000-8000-000000000002') <> 1 then
    raise exception 'member should see reaction metadata for an invite-only post';
  end if;
  if (select count(*) from public.post_reposts where post_id = '30000000-0000-4000-8000-000000000002') <> 1 then
    raise exception 'member should see repost metadata for an invite-only post';
  end if;
  if (select count(*) from public.area_events where id = '40000000-0000-4000-8000-000000000003') <> 1 then
    raise exception 'member should see invite-only event details';
  end if;
  if (select going_count from public.get_area_event_counts() where event_id = '40000000-0000-4000-8000-000000000003') <> 2 then
    raise exception 'member should receive aggregate RSVP counts, including other members/creator';
  end if;
  if (select count(*) from public.area_event_rsvps where event_id = '40000000-0000-4000-8000-000000000003') <> 1 then
    raise exception 'member should only read their own RSVP row';
  end if;
end;
$$;
reset role;

-- Non-member: open events remain visible; invite-only event and counts stay hidden.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
do $$
begin
  if (select count(*) from public.post_reactions where post_id = '30000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'non-member must not see invite-only reaction metadata';
  end if;
  if (select count(*) from public.area_events where id = '40000000-0000-4000-8000-000000000003') <> 0 then
    raise exception 'non-member must not see invite-only event details';
  end if;
  if (select count(*) from public.area_events where id = '40000000-0000-4000-8000-000000000002') <> 1 then
    raise exception 'non-member should see events in open communities';
  end if;
  if (select count(*) from public.get_area_event_counts() where event_id = '40000000-0000-4000-8000-000000000003') <> 0 then
    raise exception 'non-member must not receive invite-only RSVP aggregates';
  end if;
end;
$$;
reset role;

-- Event creator exception: can manage/read the event they created even without
-- being a member of its invite-only community; the exception does not expose posts.
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
do $$
begin
  if (select count(*) from public.area_events where id = '40000000-0000-4000-8000-000000000003') <> 1 then
    raise exception 'event creator should retain access to their invite-only event';
  end if;
  if (select interested_count from public.get_area_event_counts() where event_id = '40000000-0000-4000-8000-000000000003') <> 1 then
    raise exception 'event creator should receive aggregate counts for their event';
  end if;
  if (select count(*) from public.area_event_rsvps where event_id = '40000000-0000-4000-8000-000000000003') <> 1 then
    raise exception 'event creator should only read their own RSVP row';
  end if;
  if (select count(*) from public.posts where id = '30000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'event creator must not gain unrelated invite-only community post access';
  end if;
end;
$$;
reset role;

rollback;
