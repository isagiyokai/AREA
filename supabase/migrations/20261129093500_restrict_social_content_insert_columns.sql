-- Keep content identity and chronology server-owned on direct inserts.
-- The client only supplies fields used by the existing feed and DM flows.
begin;

revoke insert on table public.posts from authenticated;
grant insert (author_id, content, quoted_post_id, community_id)
on table public.posts to authenticated;

revoke insert on table public.replies from authenticated;
grant insert (post_id, author_id, content)
on table public.replies to authenticated;

revoke insert on table public.direct_messages from authenticated;
grant insert (sender_id, recipient_id, body)
on table public.direct_messages to authenticated;

commit;
