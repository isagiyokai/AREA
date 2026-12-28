create or replace function private.area_grade_config(p_class text)
returns table(grade_step integer, grade_title text, charter_minimum_step integer)
language sql
immutable
security invoker
set search_path=''
as $function$
  select g.ordinality::integer as grade_step,
         g.grade_title,
         case lower(btrim(coalesce(p_class,'')))
           when 'slums' then 4
           when 'lapo' then 3
           when 'nepo' then 2
         end as charter_minimum_step
  from unnest(
    case lower(btrim(coalesce(p_class,'')))
      when 'slums' then array['Street Rookie','Survivor','Street Material','Landlord','Made Man']::text[]
      when 'lapo' then array['Hustler','Plug','Chairman','Big Boy','Senior Man']::text[]
      when 'nepo' then array['Baby','Big Man','Oga','Odogwu','Billionaire']::text[]
      else array[]::text[]
    end
  ) with ordinality as g(grade_title, ordinality)
$function$;

revoke all on function private.area_grade_config(text) from public, anon, authenticated;

create or replace function public.get_area_grade_ladder(p_class text)
returns table(grade_step integer, grade_title text, charter_minimum_step integer)
language sql
stable
security definer
set search_path=''
as $function$
  select g.grade_step, g.grade_title, g.charter_minimum_step
  from private.area_grade_config(p_class) as g
  order by g.grade_step
$function$;

revoke all on function public.get_area_grade_ladder(text) from public, anon, authenticated, service_role;
grant execute on function public.get_area_grade_ladder(text) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.apply_for_territory_charter(p_name text, p_description text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_profile public.profiles;
 v_grade_index integer:=0;
 v_min_grade_index integer:=99;
 v_id uuid;
begin
 if v_user is null then raise exception 'Sign in to apply for a territory charter.'; end if;
 select * into v_profile from public.profiles where id=v_user;
 if v_profile.id is null then raise exception 'Citizen profile not found.'; end if;
 select min(charter_minimum_step) into v_min_grade_index
 from private.area_grade_config(v_profile.area_class);
 if v_min_grade_index is null then
  raise exception 'Your current class is not eligible to apply for a territory charter.';
 end if;
 select grade_step into v_grade_index
 from private.area_grade_config(v_profile.area_class)
 where grade_title=v_profile.area_grade;
 if coalesce(v_grade_index,0)<v_min_grade_index then
  raise exception 'Your current grade is not high enough. Your class must reach its charter threshold first.';
 end if;
 if exists(select 1 from public.agbero_territories where owner_id=v_user and active=true) then
  raise exception 'You already hold an active territory.';
 end if;
 insert into public.area_territory_charter_applications(applicant_id,proposed_name,description)
 values(v_user,left(btrim(p_name),60),left(btrim(coalesce(p_description,'')),500))
 returning id into v_id;
 return v_id;
exception when unique_violation then
 raise exception 'You already have a pending territory charter application.';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.area_evaluate_grade_promotion(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_profile public.profiles%rowtype;
  v_grade_list text[];
  v_grade_index integer;
  v_next_grade text;
  v_rule public.area_promotion_rules%rowtype;
  v_posts integer := 0; v_replies integer := 0; v_responders integer := 0;
  v_active_days integer := 0; v_achievements integer := 0; v_educated integer := 0;
  v_reputation integer := 100; v_paused boolean := false; v_pause_reason text;
  v_progress numeric := 0;
begin
  if p_user_id is null then return; end if;
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found or v_profile.area_class is null or v_profile.area_grade is null then return; end if;
  select array_agg(grade_title order by grade_step)
    into v_grade_list
    from private.area_grade_config(v_profile.area_class);
  if v_grade_list is null then return; end if;
  v_grade_index := array_position(v_grade_list, v_profile.area_grade);
  if v_grade_index is null or v_grade_index >= 5 then
    delete from public.area_grade_promotion_progress where user_id = p_user_id;
    return;
  end if;
  v_next_grade := v_grade_list[v_grade_index + 1];
  select * into v_rule from public.area_promotion_rules where grade_step = v_grade_index;
  if not found then return; end if;
  with qualified_posts as (
    select p.id,p.author_id,p.created_at::date as activity_day from (
      select p.*,row_number() over (partition by p.author_id,p.created_at::date order by p.created_at,p.id) as daily_rank
      from public.posts p where p.author_id=p_user_id and char_length(btrim(p.content))>=40
    ) p where p.daily_rank<=2
  ), qualified_replies as (
    select r.id,r.author_id,r.post_id,r.created_at::date as activity_day from (
      select r.*,row_number() over (partition by r.author_id,r.created_at::date order by r.created_at,r.id) as daily_rank
      from public.replies r where r.author_id=p_user_id and char_length(btrim(r.content))>=20
    ) r where r.daily_rank<=4
  ), activity_days as (
    select activity_day from qualified_posts union select activity_day from qualified_replies
  )
  select
    (select count(*)::integer from qualified_posts),
    (select count(*)::integer from qualified_replies),
    (select count(distinct r.author_id)::integer from public.replies r join public.posts p on p.id=r.post_id
      where p.author_id=p_user_id and r.author_id<>p_user_id and char_length(btrim(r.content))>=20),
    (select count(*)::integer from activity_days),
    (select count(*)::integer from public.citizen_achievements a where a.user_id=p_user_id),
    (select count(distinct pr.user_id)::integer from public.post_reactions pr join public.posts p on p.id=pr.post_id
      where p.author_id=p_user_id and pr.user_id<>p_user_id and pr.reaction_type='educated'),
    coalesce((select cr.reputation_score from public.citizen_reputation cr where cr.user_id=p_user_id),100)
  into v_posts,v_replies,v_responders,v_active_days,v_achievements,v_educated,v_reputation;
  select exists(select 1 from public.community_cases c where c.target_user_id=p_user_id
    and (c.status='voting' or (c.status='upheld' and c.penance_until>now()))) into v_paused;
  if v_paused then v_pause_reason := 'Promotion paused while a Wolves case is active or penance is being served.';
  elsif v_reputation<v_rule.min_reputation then v_pause_reason := 'Reputation must recover before promotion eligibility resumes.';
  end if;
  v_progress := least(1.0,
    v_posts::numeric/greatest(v_rule.min_qualified_posts,1),
    v_replies::numeric/greatest(v_rule.min_qualified_replies,1),
    v_responders::numeric/greatest(v_rule.min_distinct_responders,1),
    v_active_days::numeric/greatest(v_rule.min_active_days,1),
    v_achievements::numeric/greatest(v_rule.min_achievements,1),
    case when v_rule.min_educated_endorsements=0 then 1.0 else v_educated::numeric/v_rule.min_educated_endorsements end
  );
  insert into public.area_grade_promotion_progress (
    user_id,current_grade,next_grade,qualified_posts,qualified_replies,distinct_responders,active_days,
    achievements,educated_endorsements,reputation_score,progress_percent,is_paused,pause_reason,evaluated_at
  ) values (p_user_id,v_profile.area_grade,v_next_grade,v_posts,v_replies,v_responders,v_active_days,
    v_achievements,v_educated,v_reputation,least(100,greatest(0,round(v_progress*100)::integer)),
    v_paused or v_reputation<v_rule.min_reputation,v_pause_reason,now())
  on conflict(user_id) do update set current_grade=excluded.current_grade,next_grade=excluded.next_grade,
    qualified_posts=excluded.qualified_posts,qualified_replies=excluded.qualified_replies,
    distinct_responders=excluded.distinct_responders,active_days=excluded.active_days,
    achievements=excluded.achievements,educated_endorsements=excluded.educated_endorsements,
    reputation_score=excluded.reputation_score,progress_percent=excluded.progress_percent,
    is_paused=excluded.is_paused,pause_reason=excluded.pause_reason,evaluated_at=now();
  if not v_paused and v_reputation>=v_rule.min_reputation
    and v_posts>=v_rule.min_qualified_posts and v_replies>=v_rule.min_qualified_replies
    and v_responders>=v_rule.min_distinct_responders and v_active_days>=v_rule.min_active_days
    and v_achievements>=v_rule.min_achievements and v_educated>=v_rule.min_educated_endorsements then
    update public.profiles set area_grade=v_next_grade
      where id=p_user_id and area_class=v_profile.area_class and area_grade=v_profile.area_grade;
    if found then
      insert into public.area_grade_promotion_history(user_id,area_class,previous_grade,new_grade)
      values(p_user_id,v_profile.area_class,v_profile.area_grade,v_next_grade);
      perform public.area_evaluate_grade_promotion(p_user_id);
    end if;
  end if;
end;
$function$
;
