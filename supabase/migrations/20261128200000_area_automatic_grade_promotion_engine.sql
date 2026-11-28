-- AREA automatic class-grade promotion engine
create table if not exists public.area_promotion_rules (
  grade_step smallint primary key check (grade_step between 1 and 4),
  min_qualified_posts integer not null check (min_qualified_posts >= 0),
  min_qualified_replies integer not null check (min_qualified_replies >= 0),
  min_distinct_responders integer not null check (min_distinct_responders >= 0),
  min_active_days integer not null check (min_active_days >= 0),
  min_achievements integer not null check (min_achievements >= 0),
  min_educated_endorsements integer not null check (min_educated_endorsements >= 0),
  min_reputation integer not null default 80 check (min_reputation between 0 and 100),
  updated_at timestamptz not null default now()
);

insert into public.area_promotion_rules
  (grade_step,min_qualified_posts,min_qualified_replies,min_distinct_responders,min_active_days,min_achievements,min_educated_endorsements,min_reputation)
values
  (1,5,10,2,5,1,0,80),
  (2,12,25,5,12,2,1,80),
  (3,24,50,10,24,3,3,80),
  (4,40,80,18,40,4,5,80)
on conflict (grade_step) do nothing;

create table if not exists public.area_grade_promotion_progress (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  current_grade text,
  next_grade text,
  qualified_posts integer not null default 0,
  qualified_replies integer not null default 0,
  distinct_responders integer not null default 0,
  active_days integer not null default 0,
  achievements integer not null default 0,
  educated_endorsements integer not null default 0,
  reputation_score integer not null default 100,
  progress_percent smallint not null default 0 check (progress_percent between 0 and 100),
  is_paused boolean not null default false,
  pause_reason text,
  evaluated_at timestamptz not null default now()
);

create table if not exists public.area_grade_promotion_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  area_class text not null,
  previous_grade text not null,
  new_grade text not null,
  promoted_at timestamptz not null default now(),
  reason text not null default 'automatic_requirements_met'
);

alter table public.area_promotion_rules enable row level security;
alter table public.area_grade_promotion_progress enable row level security;
alter table public.area_grade_promotion_history enable row level security;

revoke all on public.area_promotion_rules from anon, authenticated;
revoke all on public.area_grade_promotion_progress from anon, authenticated;
revoke all on public.area_grade_promotion_history from anon, authenticated;
grant select on public.area_grade_promotion_progress, public.area_grade_promotion_history to authenticated;

drop policy if exists "Citizens can read own promotion progress" on public.area_grade_promotion_progress;
create policy "Citizens can read own promotion progress"
  on public.area_grade_promotion_progress for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Citizens can read own grade history" on public.area_grade_promotion_history;
create policy "Citizens can read own grade history"
  on public.area_grade_promotion_history for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.area_evaluate_grade_promotion(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_grade_list text[];
  v_grade_index integer;
  v_next_grade text;
  v_step integer;
  v_rule public.area_promotion_rules%rowtype;
  v_posts integer := 0;
  v_replies integer := 0;
  v_responders integer := 0;
  v_active_days integer := 0;
  v_achievements integer := 0;
  v_educated integer := 0;
  v_reputation integer := 100;
  v_paused boolean := false;
  v_pause_reason text;
  v_progress numeric := 0;
begin
  if p_user_id is null then return; end if;

  select * into v_profile
  from public.profiles
  where id = p_user_id
  for update;

  if not found or v_profile.area_class is null or v_profile.area_grade is null then
    return;
  end if;

  v_grade_list := case v_profile.area_class
    when 'slums' then array['Street Rookie','Survivor','Street Material','Landlord','Made Man']
    when 'lapo' then array['Hustler','Plug','Chairman','Big Boy','Senior Man']
    when 'nepo' then array['Baby','Big Man','Oga','Odogwu','Billionaire']
    else null
  end;

  if v_grade_list is null then return; end if;
  v_grade_index := array_position(v_grade_list, v_profile.area_grade);
  if v_grade_index is null or v_grade_index >= 5 then
    delete from public.area_grade_promotion_progress where user_id = p_user_id;
    return;
  end if;

  v_step := v_grade_index;
  v_next_grade := v_grade_list[v_grade_index + 1];

  select * into v_rule from public.area_promotion_rules where grade_step = v_step;
  if not found then return; end if;

  with qualified_posts as (
    select p.id, p.author_id, p.created_at::date as activity_day
    from (
      select p.*,
        row_number() over (partition by p.author_id, p.created_at::date order by p.created_at, p.id) as daily_rank
      from public.posts p
      where p.author_id = p_user_id
        and char_length(btrim(p.content)) >= 40
    ) p
    where p.daily_rank <= 2
  ),
  qualified_replies as (
    select r.id, r.author_id, r.post_id, r.created_at::date as activity_day
    from (
      select r.*,
        row_number() over (partition by r.author_id, r.created_at::date order by r.created_at, r.id) as daily_rank
      from public.replies r
      where r.author_id = p_user_id
        and char_length(btrim(r.content)) >= 20
    ) r
    where r.daily_rank <= 4
  ),
  activity_days as (
    select activity_day from qualified_posts
    union
    select activity_day from qualified_replies
  )
  select
    (select count(*)::integer from qualified_posts),
    (select count(*)::integer from qualified_replies),
    (select count(distinct r.author_id)::integer
       from public.replies r
       join public.posts p on p.id = r.post_id
      where p.author_id = p_user_id
        and r.author_id <> p_user_id
        and char_length(btrim(r.content)) >= 20),
    (select count(*)::integer from activity_days),
    (select count(*)::integer from public.citizen_achievements a where a.user_id = p_user_id),
    (select count(distinct pr.user_id)::integer
       from public.post_reactions pr
       join public.posts p on p.id = pr.post_id
      where p.author_id = p_user_id
        and pr.user_id <> p_user_id
        and pr.reaction_type = 'educated'),
    coalesce((select cr.reputation_score from public.citizen_reputation cr where cr.user_id = p_user_id),100)
  into v_posts,v_replies,v_responders,v_active_days,v_achievements,v_educated,v_reputation;

  select exists (
    select 1 from public.community_cases c
    where c.target_user_id = p_user_id
      and (
        c.status = 'voting'
        or (c.status = 'upheld' and c.penance_until > now())
      )
  ) into v_paused;

  if v_paused then
    v_pause_reason := 'Promotion paused while a Wolves case is active or penance is being served.';
  elsif v_reputation < v_rule.min_reputation then
    v_pause_reason := 'Reputation must recover before promotion eligibility resumes.';
  end if;

  v_progress := least(
    1.0,
    v_posts::numeric / greatest(v_rule.min_qualified_posts,1),
    v_replies::numeric / greatest(v_rule.min_qualified_replies,1),
    v_responders::numeric / greatest(v_rule.min_distinct_responders,1),
    v_active_days::numeric / greatest(v_rule.min_active_days,1),
    v_achievements::numeric / greatest(v_rule.min_achievements,1),
    case when v_rule.min_educated_endorsements = 0 then 1.0
         else v_educated::numeric / v_rule.min_educated_endorsements end
  );

  insert into public.area_grade_promotion_progress (
    user_id,current_grade,next_grade,qualified_posts,qualified_replies,
    distinct_responders,active_days,achievements,educated_endorsements,
    reputation_score,progress_percent,is_paused,pause_reason,evaluated_at
  ) values (
    p_user_id,v_profile.area_grade,v_next_grade,v_posts,v_replies,
    v_responders,v_active_days,v_achievements,v_educated,
    v_reputation,least(100,greatest(0,round(v_progress * 100)::integer)),
    v_paused or v_reputation < v_rule.min_reputation,v_pause_reason,now()
  )
  on conflict (user_id) do update set
    current_grade = excluded.current_grade,
    next_grade = excluded.next_grade,
    qualified_posts = excluded.qualified_posts,
    qualified_replies = excluded.qualified_replies,
    distinct_responders = excluded.distinct_responders,
    active_days = excluded.active_days,
    achievements = excluded.achievements,
    educated_endorsements = excluded.educated_endorsements,
    reputation_score = excluded.reputation_score,
    progress_percent = excluded.progress_percent,
    is_paused = excluded.is_paused,
    pause_reason = excluded.pause_reason,
    evaluated_at = now();

  if not v_paused
     and v_reputation >= v_rule.min_reputation
     and v_posts >= v_rule.min_qualified_posts
     and v_replies >= v_rule.min_qualified_replies
     and v_responders >= v_rule.min_distinct_responders
     and v_active_days >= v_rule.min_active_days
     and v_achievements >= v_rule.min_achievements
     and v_educated >= v_rule.min_educated_endorsements then

    update public.profiles
       set area_grade = v_next_grade
     where id = p_user_id
       and area_class = v_profile.area_class
       and area_grade = v_profile.area_grade;

    if found then
      insert into public.area_grade_promotion_history
        (user_id,area_class,previous_grade,new_grade)
      values
        (p_user_id,v_profile.area_class,v_profile.area_grade,v_next_grade);

      -- Re-evaluate once at the next grade so the citizen sees the next milestone,
      -- but do not skip grades in a single event.
      perform public.area_evaluate_grade_promotion(p_user_id);
    end if;
  end if;
end;
$$;

revoke all on function public.area_evaluate_grade_promotion(uuid) from public, anon, authenticated;

create or replace function public.area_promotion_event_dispatch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if tg_table_name = 'posts' then
    perform public.area_evaluate_grade_promotion(new.author_id);
  elsif tg_table_name = 'replies' then
    perform public.area_evaluate_grade_promotion(new.author_id);
    select p.author_id into v_owner from public.posts p where p.id = new.post_id;
    if v_owner is not null and v_owner <> new.author_id then
      perform public.area_evaluate_grade_promotion(v_owner);
    end if;
  elsif tg_table_name = 'post_reactions' then
    if new.reaction_type = 'educated' then
      select p.author_id into v_owner from public.posts p where p.id = new.post_id;
      if v_owner is not null then perform public.area_evaluate_grade_promotion(v_owner); end if;
    end if;
  elsif tg_table_name = 'community_cases' then
    perform public.area_evaluate_grade_promotion(new.target_user_id);
  end if;
  return new;
end;
$$;

revoke all on function public.area_promotion_event_dispatch() from public, anon, authenticated;

drop trigger if exists area_promotion_after_post on public.posts;
create trigger area_promotion_after_post
after insert on public.posts
for each row execute function public.area_promotion_event_dispatch();

drop trigger if exists area_promotion_after_reply on public.replies;
create trigger area_promotion_after_reply
after insert on public.replies
for each row execute function public.area_promotion_event_dispatch();

drop trigger if exists area_promotion_after_educated_reaction on public.post_reactions;
create trigger area_promotion_after_educated_reaction
after insert or update of reaction_type on public.post_reactions
for each row execute function public.area_promotion_event_dispatch();

drop trigger if exists area_promotion_after_case_update on public.community_cases;
create trigger area_promotion_after_case_update
after update of status, penance_until on public.community_cases
for each row execute function public.area_promotion_event_dispatch();

create index if not exists area_grade_promotion_history_user_time_idx
  on public.area_grade_promotion_history(user_id,promoted_at desc);
