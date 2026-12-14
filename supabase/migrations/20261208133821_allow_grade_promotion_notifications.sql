-- Recovered from pg_stat_statements for remote migration 20261208133821.
-- This is historical migration source; it has not been applied by this branch.
alter table public.notifications
  drop constraint if exists notifications_notification_type_check;

alter table public.notifications
  add constraint notifications_notification_type_check
  check (notification_type = any (array[
    'argument_invitation','argument_response','argument_escalation','escalation_response',
    'post_reply','quote_post','mention_post','mention_reply','direct_message',
    'community_case_opened','community_case_resolved','starter_introduction','chronicle_outcome',
    'grade_promotion'
  ]::text[]));

create or replace function public.area_notify_grade_promotion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (
    recipient_id,
    actor_id,
    notification_type,
    message
  )
  values (
    new.user_id,
    null,
    'grade_promotion',
    'You have moved up: ' || new.previous_grade || ' → ' || new.new_grade || '. Your new grade is now part of your AREA record.'
  );
  return new;
end;
$$;

revoke all on function public.area_notify_grade_promotion() from public, anon, authenticated;

drop trigger if exists area_grade_promotion_notify on public.area_grade_promotion_history;
create trigger area_grade_promotion_notify
after insert on public.area_grade_promotion_history
for each row execute function public.area_notify_grade_promotion();
