-- Notify only citizens who took part in the Chronicle decision when its real-world outcome is recorded.
alter table public.notifications
  add column if not exists chronicle_entry_id uuid references public.area_chronicle_entries(id) on delete cascade;

alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
  check (notification_type = any (array[
    'argument_invitation','argument_response','argument_escalation','escalation_response',
    'post_reply','quote_post','mention_post','mention_reply','direct_message',
    'community_case_opened','community_case_resolved','starter_introduction','chronicle_outcome'
  ]::text[]));

create index if not exists notifications_chronicle_entry_idx
  on public.notifications(chronicle_entry_id) where chronicle_entry_id is not null;

create or replace function private.notify_chronicle_decision_outcome()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry_id uuid;
  v_title text;
  v_actor_id uuid;
begin
  select d.entry_id, e.title
    into v_entry_id, v_title
  from public.area_chronicle_decisions d
  join public.area_chronicle_entries e on e.id = d.entry_id
  where d.id = new.decision_id and e.status = 'published';

  if v_entry_id is null then return new; end if;
  v_actor_id := new.recorded_by;

  insert into public.notifications(recipient_id, actor_id, notification_type, message, chronicle_entry_id)
  select distinct participants.user_id, v_actor_id, 'chronicle_outcome',
    left('The outcome is in: ' || v_title || '. See what happened.', 240),
    new.outcome_entry_id
  from (
    select v.user_id
    from public.area_chronicle_decision_votes v
    where v.decision_id = new.decision_id
    union
    select d.author_id
    from public.area_chronicle_discussions d
    where d.entry_id = v_entry_id
  ) participants
  where participants.user_id is not null
    and participants.user_id <> coalesce(v_actor_id, '00000000-0000-0000-0000-000000000000'::uuid)
    and not exists (
      select 1 from public.user_blocks b
      where (b.user_id = participants.user_id and b.blocked_user_id = v_actor_id)
         or (b.user_id = v_actor_id and b.blocked_user_id = participants.user_id)
    );

  return new;
end;
$function$;

revoke all on function private.notify_chronicle_decision_outcome() from public, anon, authenticated;
drop trigger if exists chronicle_decision_outcome_notifications on public.area_chronicle_decision_outcomes;
create trigger chronicle_decision_outcome_notifications
  after insert on public.area_chronicle_decision_outcomes
  for each row execute function private.notify_chronicle_decision_outcome();
