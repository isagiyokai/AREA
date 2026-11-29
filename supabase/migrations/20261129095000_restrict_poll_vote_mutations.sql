-- Poll votes may only be created with client-owned identity fields, and
-- an existing vote may only change its selected option.
begin;

revoke insert on table public.poll_votes from authenticated;
grant insert (poll_id, option_id, user_id)
on table public.poll_votes to authenticated;

revoke update on table public.poll_votes from authenticated;
grant update (option_id)
on table public.poll_votes to authenticated;

commit;
