-- Serialize Wolves votes with case resolution and enforce Agbero duty obligations before release.

create or replace function public.owner_release_agbero_citizen(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare v_membership public.agbero_memberships;
begin
  select m.* into v_membership
  from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id and m.status='inside' and t.owner_id=auth.uid()
  for update of m;

  if v_membership.id is null then
    raise exception 'Only the territory owner can release this citizen.';
  end if;

  if v_membership.duty_paid_ac<v_membership.duty_due_ac
     and (v_membership.noncash_obligation is null or not v_membership.noncash_completed) then
    raise exception 'Set and complete the non-cash stamp-duty obligation, or have the citizen settle the duty, before release.';
  end if;

  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac
     and (v_membership.recharge_obligation is null or not v_membership.recharge_obligation_completed) then
    raise exception 'Set and complete the non-cash recharge obligation, or have the citizen settle the recharge, before release.';
  end if;

  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac then
    insert into public.debtless_survivor_awards(citizen_id,earned_at)
    values(v_membership.citizen_id,now())
    on conflict(citizen_id) do nothing;
  end if;

  update public.agbero_memberships
  set status='released',released_at=now()
  where id=p_membership_id;
end;
$function$;

create or replace function public.vote_community_case(p_case_id uuid, p_uphold boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare v_user uuid:=auth.uid();v_case public.community_cases;
begin
 if v_user is null then raise exception 'Sign in to vote.';end if;
 if p_uphold is null then raise exception 'Choose uphold or dismiss.';end if;

 select * into v_case from public.community_cases where id=p_case_id for update;
 if v_case.id is null or v_case.phase<>'judgment' or v_case.status<>'voting' or v_case.vote_closes_at<=now() then
  raise exception 'This Wolves judgment is closed.';
 end if;

 if v_case.target_user_id=v_user or v_case.reporter_id=v_user or v_case.offended_user_id=v_user
  or exists(select 1 from public.community_case_witness_reports wr where wr.case_id=p_case_id and wr.reporter_id=v_user)
  or exists(select 1 from public.posts p where p.id=v_case.discussion_post_id and p.author_id=v_user)
  or exists(select 1 from public.replies r where r.post_id=v_case.discussion_post_id and r.author_id=v_user) then
  raise exception 'Citizens directly involved in the conversation or its reports cannot judge this case.';
 end if;

 if not exists(select 1 from public.profiles p where p.id=v_user and p.created_at<=now()-interval '24 hours') then
  raise exception 'Your account must be at least 24 hours old to vote.';
 end if;
 if not(
  exists(select 1 from public.posts p where p.author_id=v_user and p.created_at>now()-interval '30 days')
  or exists(select 1 from public.replies r where r.author_id=v_user and r.created_at>now()-interval '30 days')
 ) then
  raise exception 'Only recently active citizens can vote.';
 end if;
 if exists(select 1 from public.user_blocks b where
  (b.user_id=v_user and b.blocked_user_id=v_case.target_user_id)
  or (b.user_id=v_case.target_user_id and b.blocked_user_id=v_user)
 ) then
  raise exception 'A block exists between you and this citizen; you cannot vote on this case.';
 end if;

 insert into public.community_case_votes(case_id,voter_id,uphold)
 values(p_case_id,v_user,p_uphold)
 on conflict(case_id,voter_id) do update set uphold=excluded.uphold,created_at=now();
end;
$function$;

create or replace function public.vote_community_witness_case(p_case_id uuid, p_supports_hearing boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare v_user uuid:=auth.uid();v_case public.community_cases;v_weight integer;v_reporters integer;
begin
 if v_user is null then raise exception 'Sign in to vote.';end if;
 if p_supports_hearing is null then raise exception 'Choose whether to support or oppose a hearing.';end if;

 select * into v_case from public.community_cases where id=p_case_id for update;
 if v_case.id is null or v_case.phase<>'witnessing' or v_case.status<>'voting' or v_case.vote_closes_at<=now() then
  raise exception 'This witness review is closed.';
 end if;

 select coalesce(sum(report_weight),0),count(distinct reporter_id)
 into v_weight,v_reporters
 from public.community_case_witness_reports where case_id=p_case_id;
 if v_weight<3 or v_reporters<2 then
  raise exception 'The conversation needs more independent reports before a hearing can be voted on.';
 end if;

 if v_user=v_case.target_user_id or v_user=v_case.reporter_id
  or exists(select 1 from public.community_case_witness_reports where case_id=p_case_id and reporter_id=v_user)
  or exists(select 1 from public.posts p where p.id=v_case.discussion_post_id and p.author_id=v_user)
  or exists(select 1 from public.replies r where r.post_id=v_case.discussion_post_id and r.author_id=v_user) then
  raise exception 'Citizens directly involved in the conversation or its reports cannot judge this stage.';
 end if;

 if not exists(select 1 from public.profiles p where p.id=v_user and p.created_at<=now()-interval '24 hours') then
  raise exception 'Your account must be at least 24 hours old to vote.';
 end if;
 if not(
  exists(select 1 from public.posts p where p.author_id=v_user and p.created_at>now()-interval '30 days')
  or exists(select 1 from public.replies r where r.author_id=v_user and r.created_at>now()-interval '30 days')
 ) then
  raise exception 'Only recently active citizens can vote.';
 end if;
 if exists(select 1 from public.user_blocks b where
  (b.user_id=v_user and b.blocked_user_id=v_case.target_user_id)
  or (b.user_id=v_case.target_user_id and b.blocked_user_id=v_user)
 ) then
  raise exception 'A block exists between you and this citizen; you cannot vote on this case.';
 end if;

 insert into public.community_case_witness_votes(case_id,voter_id,supports_hearing)
 values(p_case_id,v_user,p_supports_hearing)
 on conflict(case_id,voter_id) do update
 set supports_hearing=excluded.supports_hearing,created_at=now();
end;
$function$;
