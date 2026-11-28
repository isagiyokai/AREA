-- Shared, authenticated cross-community conversation for the whole AREA society.
create table if not exists public.area_society_chat_messages (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 1500),
 created_at timestamptz not null default now()
);
create index if not exists area_society_chat_created_idx on public.area_society_chat_messages(created_at desc);
create index if not exists area_society_chat_sender_created_idx on public.area_society_chat_messages(sender_id,created_at desc);
alter table public.area_society_chat_messages enable row level security;
drop policy if exists "Authenticated citizens read society chat" on public.area_society_chat_messages;
create policy "Authenticated citizens read society chat" on public.area_society_chat_messages
 for select to authenticated using (
  not exists (
   select 1 from public.user_blocks b
   where (b.user_id=(select auth.uid()) and b.blocked_user_id=sender_id)
      or (b.user_id=sender_id and b.blocked_user_id=(select auth.uid()))
  )
 );
drop policy if exists "Citizens send society chat messages" on public.area_society_chat_messages;
create policy "Citizens send society chat messages" on public.area_society_chat_messages
 for insert to authenticated with check (sender_id=(select auth.uid()));
revoke all on public.area_society_chat_messages from public,anon,authenticated;
grant select,insert on public.area_society_chat_messages to authenticated;
create or replace function private.area_guard_society_chat_message()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare v_user uuid := auth.uid();
begin
 if v_user is null or new.sender_id is distinct from v_user then
  raise exception 'Sign in to join the society conversation.';
 end if;
 if char_length(btrim(coalesce(new.body,''))) not between 1 and 1500 then
  raise exception 'Messages must be between 1 and 1,500 characters.';
 end if;
 if exists(select 1 from public.citizen_penances cp where cp.user_id=v_user and cp.ends_at>now()) then
  raise exception 'You cannot send messages while serving an active penance.';
 end if;
 if not exists(select 1 from public.profiles p where p.id=v_user and p.area_entry_tier is not null) then
  raise exception 'Complete your AREA entry before joining the society conversation.';
 end if;
 if exists(select 1 from public.agbero_territories t where t.active=true)
    and not exists(select 1 from public.agbero_memberships m where m.citizen_id=v_user and m.status='inside') then
  raise exception 'Enter an active territory before participating in the street.';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
 if (select count(*) from public.area_society_chat_messages m where m.sender_id=v_user and m.created_at>now()-interval '15 seconds') >= 5 then
  raise exception 'Slow down a little before sending another message.';
 end if;
 return new;
end;
$function$;
revoke all on function private.area_guard_society_chat_message() from public,anon,authenticated;
drop trigger if exists area_guard_society_chat_message on public.area_society_chat_messages;
create trigger area_guard_society_chat_message before insert on public.area_society_chat_messages
 for each row execute function private.area_guard_society_chat_message();
do $publication$
begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='area_society_chat_messages') then
  alter publication supabase_realtime add table public.area_society_chat_messages;
 end if;
end
$publication$;
