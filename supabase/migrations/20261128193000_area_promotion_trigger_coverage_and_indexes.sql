-- Complete promotion event coverage and support its per-citizen metric queries.
create index if not exists area_posts_author_created_idx
  on public.posts(author_id,created_at);
create index if not exists area_replies_author_created_idx
  on public.replies(author_id,created_at);
create index if not exists area_replies_post_author_idx
  on public.replies(post_id,author_id);
create index if not exists area_educated_reactions_post_user_idx
  on public.post_reactions(post_id,user_id)
  where reaction_type='educated';
create index if not exists area_community_cases_target_status_idx
  on public.community_cases(target_user_id,status,penance_until);

create or replace function public.area_promotion_event_dispatch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if tg_table_name='posts' then
    perform public.area_evaluate_grade_promotion(new.author_id);
  elsif tg_table_name='replies' then
    perform public.area_evaluate_grade_promotion(new.author_id);
    select p.author_id into v_owner from public.posts p where p.id=new.post_id;
    if v_owner is not null and v_owner<>new.author_id then
      perform public.area_evaluate_grade_promotion(v_owner);
    end if;
  elsif tg_table_name='post_reactions' then
    if new.reaction_type='educated' or (tg_op='UPDATE' and old.reaction_type='educated') then
      select p.author_id into v_owner from public.posts p where p.id=new.post_id;
      if v_owner is not null then perform public.area_evaluate_grade_promotion(v_owner); end if;
    end if;
  elsif tg_table_name='community_cases' then
    perform public.area_evaluate_grade_promotion(new.target_user_id);
  end if;
  return new;
end;
$$;

drop trigger if exists area_promotion_after_post on public.posts;
create trigger area_promotion_after_post
after insert or update of content on public.posts
for each row execute function public.area_promotion_event_dispatch();

drop trigger if exists area_promotion_after_reply on public.replies;
create trigger area_promotion_after_reply
after insert or update of content on public.replies
for each row execute function public.area_promotion_event_dispatch();

drop trigger if exists area_promotion_after_case_update on public.community_cases;
create trigger area_promotion_after_case_update
after insert or update of status,penance_until on public.community_cases
for each row execute function public.area_promotion_event_dispatch();

revoke all on function public.area_promotion_event_dispatch() from public,anon,authenticated;
