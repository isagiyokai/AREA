-- Public promotion recognition and citizen notifications.
drop policy if exists "Public can read grade promotion history" on public.area_grade_promotion_history;
create policy "Public can read grade promotion history"
  on public.area_grade_promotion_history
  for select to anon, authenticated
  using (true);
grant select on public.area_grade_promotion_history to anon, authenticated;

create or replace view public.area_recent_promotions
with (security_invoker = true)
as
select h.id,h.user_id,p.username,p.display_name,h.area_class,
       h.previous_grade,h.new_grade,h.promoted_at
from public.area_grade_promotion_history h
join public.profiles p on p.id=h.user_id
order by h.promoted_at desc;

grant select on public.area_recent_promotions to anon, authenticated;

create or replace function public.area_notify_grade_promotion()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.notifications(recipient_id,actor_id,notification_type,message)
  values(new.user_id,null,'grade_promotion',
    'You have moved up: ' || new.previous_grade || ' → ' || new.new_grade ||
    '. Your new grade is now part of your AREA record.');
  return new;
end;
$$;

revoke all on function public.area_notify_grade_promotion() from public,anon,authenticated;
drop trigger if exists area_grade_promotion_notify on public.area_grade_promotion_history;
create trigger area_grade_promotion_notify after insert on public.area_grade_promotion_history
for each row execute function public.area_notify_grade_promotion();

create index if not exists area_grade_promotion_history_public_feed_idx
on public.area_grade_promotion_history(promoted_at desc);
