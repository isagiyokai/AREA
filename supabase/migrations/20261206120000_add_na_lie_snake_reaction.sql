alter table public.post_reactions drop constraint if exists post_reactions_reaction_type_check;
alter table public.post_reactions add constraint post_reactions_reaction_type_check
check (reaction_type = any (array['valid'::text,'cap'::text,'laugh'::text,'wahala'::text,'educated'::text,'na_lie'::text]));