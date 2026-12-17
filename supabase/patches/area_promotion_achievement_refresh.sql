-- Refresh citizen grade progress whenever any achievement source changes.
-- citizen_achievements remains a derived, security-invoker view; no stored
-- achievement rows or user-controlled award paths are introduced.

alter function public.area_evaluate_grade_promotion(uuid) set search_path = '';

create or replace function public.area_promotion_event_dispatch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner uuid;
begin
  if tg_table_name = 'posts' then
    perform public.area_evaluate_grade_promotion(new.author_id);

  elsif tg_table_name = 'replies' then
    perform public.area_evaluate_grade_promotion(new.author_id);
    select p.author_id into v_owner
    from public.posts p
    where p.id = new.post_id;

    if v_owner is not null and v_owner <> new.author_id then
      perform public.area_evaluate_grade_promotion(v_owner);
    end if;

  elsif tg_table_name = 'post_reactions' then
    if new.reaction_type = 'educated'
       or (tg_op = 'UPDATE' and old.reaction_type = 'educated') then
      select p.author_id into v_owner
      from public.posts p
      where p.id = new.post_id;

      if v_owner is not null then
        perform public.area_evaluate_grade_promotion(v_owner);
      end if;
    end if;

  elsif tg_table_name = 'community_cases' then
    if tg_op = 'DELETE' then
      perform public.area_evaluate_grade_promotion(old.target_user_id);
    else
      perform public.area_evaluate_grade_promotion(new.target_user_id);
    end if;

  elsif tg_table_name = 'follows' then
    if tg_op = 'DELETE' then
      perform public.area_evaluate_grade_promotion(old.follower_id);
      if old.followed_id is distinct from old.follower_id then
        perform public.area_evaluate_grade_promotion(old.followed_id);
      end if;
    else
      perform public.area_evaluate_grade_promotion(new.follower_id);
      if new.followed_id is distinct from new.follower_id then
        perform public.area_evaluate_grade_promotion(new.followed_id);
      end if;
    end if;

  elsif tg_table_name = 'argument_challenges' then
    if tg_op = 'DELETE' then
      perform public.area_evaluate_grade_promotion(old.challenger_id);
      if old.challenged_id is distinct from old.challenger_id then
        perform public.area_evaluate_grade_promotion(old.challenged_id);
      end if;
    else
      perform public.area_evaluate_grade_promotion(new.challenger_id);
      if new.challenged_id is distinct from new.challenger_id then
        perform public.area_evaluate_grade_promotion(new.challenged_id);
      end if;
    end if;

  elsif tg_table_name = 'debtless_survivor_awards' then
    if tg_op = 'DELETE' then
      perform public.area_evaluate_grade_promotion(old.citizen_id);
    else
      perform public.area_evaluate_grade_promotion(new.citizen_id);
    end if;

  elsif tg_table_name = 'citizen_comeback_awards' then
    if tg_op = 'DELETE' then
      perform public.area_evaluate_grade_promotion(old.citizen_id);
    else
      perform public.area_evaluate_grade_promotion(new.citizen_id);
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function public.area_promotion_event_dispatch() from public, anon, authenticated;

drop trigger if exists area_promotion_after_follow on public.follows;
create trigger area_promotion_after_follow
after insert or delete on public.follows
for each row execute function public.area_promotion_event_dispatch();

drop trigger if exists area_promotion_after_argument_challenge on public.argument_challenges;
create trigger area_promotion_after_argument_challenge
after insert or delete or update of challenger_id, challenged_id on public.argument_challenges
for each row execute function public.area_promotion_event_dispatch();

drop trigger if exists area_promotion_after_debtless_award on public.debtless_survivor_awards;
create trigger area_promotion_after_debtless_award
after insert or delete on public.debtless_survivor_awards
for each row execute function public.area_promotion_event_dispatch();

drop trigger if exists area_promotion_after_comeback_award on public.citizen_comeback_awards;
create trigger area_promotion_after_comeback_award
after insert or delete on public.citizen_comeback_awards
for each row execute function public.area_promotion_event_dispatch();


-- A removed case can unpause promotion immediately; do not wait for another post.
drop trigger if exists area_promotion_after_case_update on public.community_cases;
create trigger area_promotion_after_case_update
after insert or update of status, penance_until or delete on public.community_cases
for each row execute function public.area_promotion_event_dispatch();
