-- AREA column-level write permissions.
-- RLS controls row ownership; these grants also restrict which fields a citizen
-- can mutate on their own rows. Upsert conflict keys remain writable where the
-- existing client uses them, but identity and chronology fields are protected.

REVOKE UPDATE ON TABLE public.posts FROM PUBLIC, anon, authenticated;
GRANT UPDATE (content) ON TABLE public.posts TO authenticated;

REVOKE UPDATE ON TABLE public.replies FROM PUBLIC, anon, authenticated;
GRANT UPDATE (content) ON TABLE public.replies TO authenticated;

-- The client uses ON CONFLICT upserts for these three user-owned actions.
-- Permit only the conflict keys and the intended mutable value, never timestamps.
REVOKE UPDATE ON TABLE public.post_reactions FROM PUBLIC, anon, authenticated;
GRANT UPDATE (post_id, user_id, reaction_type) ON TABLE public.post_reactions TO authenticated;

REVOKE UPDATE ON TABLE public.poll_votes FROM PUBLIC, anon, authenticated;
GRANT UPDATE (poll_id, option_id, user_id) ON TABLE public.poll_votes TO authenticated;

REVOKE UPDATE ON TABLE public.area_event_rsvps FROM PUBLIC, anon, authenticated;
GRANT UPDATE (event_id, user_id, status) ON TABLE public.area_event_rsvps TO authenticated;

-- Poll authors may adjust only the poll's closing time.
REVOKE UPDATE ON TABLE public.post_polls FROM PUBLIC, anon, authenticated;
GRANT UPDATE (ends_at) ON TABLE public.post_polls TO authenticated;
