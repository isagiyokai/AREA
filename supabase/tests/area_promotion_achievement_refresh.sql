begin;

insert into public.profiles(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004'),
 ('10000000-0000-4000-8000-000000000005'),
 ('10000000-0000-4000-8000-000000000006');

-- Existing promotion sources remain connected.
insert into public.posts(id,author_id,content) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','A considered first post that is long enough to qualify.');
insert into public.replies(id,post_id,author_id,content) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','A considered reply that is long enough to qualify.');
insert into public.post_reactions(post_id,user_id,reaction_type) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','educated');
insert into public.community_cases(target_user_id,status) values
 ('10000000-0000-4000-8000-000000000004','voting');

truncate public.promotion_calls;
delete from public.community_cases where target_user_id='10000000-0000-4000-8000-000000000004';
do $case_delete$
begin
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000004') then
    raise exception 'Community case deletion did not refresh the former target.';
  end if;
end;
$case_delete$;

-- Follow milestones must refresh both sides of the relationship.
truncate public.promotion_calls;
insert into public.follows(follower_id,followed_id) values
 ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002');

do $follow_insert$
begin
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000001') then
    raise exception 'Follow insert did not refresh the follower.';
  end if;
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000002') then
    raise exception 'Follow insert did not refresh the followed citizen.';
  end if;
end;
$follow_insert$;

truncate public.promotion_calls;
delete from public.follows
where follower_id='10000000-0000-4000-8000-000000000001'
  and followed_id='10000000-0000-4000-8000-000000000002';

do $follow_delete$
begin
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000001') then
    raise exception 'Follow delete did not refresh the former follower.';
  end if;
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000002') then
    raise exception 'Follow delete did not refresh the former followed citizen.';
  end if;
end;
$follow_delete$;

-- Gbas Gbos creates two achievement candidates: Yard Debut and Yard Regular.
truncate public.promotion_calls;
insert into public.argument_challenges(id,challenger_id,challenged_id) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003');

do $challenge_insert$
begin
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000001') then
    raise exception 'Gbas Gbos insert did not refresh the challenger.';
  end if;
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000003') then
    raise exception 'Gbas Gbos insert did not refresh the challenged citizen.';
  end if;
end;
$challenge_insert$;

truncate public.promotion_calls;
delete from public.argument_challenges where id='40000000-0000-4000-8000-000000000001';

do $challenge_delete$
begin
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000001') then
    raise exception 'Gbas Gbos delete did not refresh the former challenger.';
  end if;
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000003') then
    raise exception 'Gbas Gbos delete did not refresh the former challenged citizen.';
  end if;
end;
$challenge_delete$;

-- Agbero release and comeback awards refresh the citizen after the source row exists.
truncate public.promotion_calls;
insert into public.debtless_survivor_awards(citizen_id) values ('10000000-0000-4000-8000-000000000005');

do $debtless$
begin
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000005') then
    raise exception 'Debtless Survivor award did not refresh grade progress.';
  end if;
end;
$debtless$;

truncate public.promotion_calls;
insert into public.citizen_comeback_awards(citizen_id,case_id) values
 ('10000000-0000-4000-8000-000000000006','50000000-0000-4000-8000-000000000001');

do $comeback$
begin
  if not exists(select 1 from public.promotion_calls where user_id='10000000-0000-4000-8000-000000000006') then
    raise exception 'Comeback award did not refresh grade progress.';
  end if;
end;
$comeback$;

-- Trigger security is hardened without changing the progression calculation.
do $security$
declare
  v_config text[];
begin
  select proconfig into v_config
  from pg_proc
  where oid='public.area_promotion_event_dispatch()'::regprocedure;
  if not ('search_path=""' = any(v_config)) then
    raise exception 'Promotion trigger function must use an empty search_path.';
  end if;

  select proconfig into v_config
  from pg_proc
  where oid='public.area_evaluate_grade_promotion(uuid)'::regprocedure;
  if not ('search_path=""' = any(v_config)) then
    raise exception 'Promotion evaluator must use an empty search_path.';
  end if;
end;
$security$;

rollback;
