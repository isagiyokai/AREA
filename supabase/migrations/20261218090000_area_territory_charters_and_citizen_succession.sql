-- Territory charters: open passage, tollbound passage, and citizen-led succession.
alter table public.agbero_territories
  add column if not exists access_mode text not null default 'open'
    check (access_mode in ('open','tollbound'));

comment on column public.agbero_territories.access_mode is
  'open permits free entry and self-exit; tollbound applies configured entry duties and requires settlement or completed obligations before exit.';

create table if not exists public.area_territory_challenges (
  id uuid primary key default gen_random_uuid(),
  territory_id uuid not null references public.agbero_territories(id) on delete cascade,
  challenger_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'open' check (status in ('open','resolved')),
  result text check (result is null or result in ('overthrown','defended')),
  support_votes integer not null default 0 check (support_votes >= 0),
  oppose_votes integer not null default 0 check (oppose_votes >= 0),
  created_at timestamptz not null default now(),
  closes_at timestamptz not null default (now() + interval '24 hours'),
  resolved_at timestamptz,
  check ((status = 'open' and result is null and resolved_at is null)
      or (status = 'resolved' and result is not null and resolved_at is not null))
);
create unique index if not exists agbero_one_active_territory_per_owner
  on public.agbero_territories(owner_id) where active = true;
create unique index if not exists area_one_open_territory_challenge
  on public.area_territory_challenges(territory_id) where status = 'open';
create index if not exists area_territory_challenges_recent_idx
  on public.area_territory_challenges(territory_id, created_at desc);

create table if not exists public.area_territory_challenge_votes (
  challenge_id uuid not null references public.area_territory_challenges(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  support boolean not null,
  created_at timestamptz not null default now(),
  primary key (challenge_id, voter_id)
);
alter table public.area_territory_challenges enable row level security;
alter table public.area_territory_challenge_votes enable row level security;
revoke all on public.area_territory_challenges, public.area_territory_challenge_votes from public, anon, authenticated;
grant select on public.area_territory_challenges to authenticated;
drop policy if exists "Citizens can see territory challenges" on public.area_territory_challenges;
create policy "Citizens can see territory challenges"
  on public.area_territory_challenges for select to authenticated using (true);
-- Votes remain private; only aggregate counts and the caller's own vote leave the database.

create or replace function public.owner_set_agbero_access_mode(
  p_territory_id uuid,
  p_access_mode text
) returns void
language plpgsql security definer set search_path = ''
as $function$
begin
  if p_access_mode is null or p_access_mode not in ('open','tollbound') then
    raise exception 'Choose open passage or tollbound passage.';
  end if;
  update public.agbero_territories
  set access_mode = p_access_mode
  where id = p_territory_id and owner_id = auth.uid() and active = true;
  if not found then
    raise exception 'Only the active territory owner can change its passage rules.';
  end if;
end;
$function$;
revoke all on function public.owner_set_agbero_access_mode(uuid,text) from public, anon;
grant execute on function public.owner_set_agbero_access_mode(uuid,text) to authenticated;

create or replace function public.agbero_enter_territory(p_territory_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_territory public.agbero_territories;
  v_balance bigint := 0;
  v_recharge_due bigint := 500;
  v_recharge_paid bigint := 0;
  v_duty_paid bigint := 0;
  v_area_share bigint := 0;
  v_owner_share bigint := 0;
  v_share_pct bigint := 0;
  v_membership uuid;
begin
  if v_user is null then raise exception 'Sign in before entering a territory.'; end if;
  if exists(select 1 from public.agbero_memberships where citizen_id=v_user and status='inside') then
    raise exception 'You are already inside a territory. Settle your current passage or ask its owner to release you before moving on.';
  end if;
  select * into v_territory from public.agbero_territories
  where id=p_territory_id and active=true;
  if v_territory.id is null then raise exception 'This territory is unavailable.'; end if;
  if v_territory.owner_id=v_user then raise exception 'You cannot be held inside your own territory.'; end if;

  -- Open passage means exactly that: no entry recharge, stamp duty, or exit lock.
  if v_territory.access_mode = 'open' then
    insert into public.agbero_memberships(
      territory_id,citizen_id,duty_due_ac,duty_paid_ac,recharge_due_ac,recharge_paid_ac
    ) values (p_territory_id,v_user,0,0,0,0)
    returning id into v_membership;
    return jsonb_build_object(
      'membership_id',v_membership,'territory',v_territory.name,
      'access_mode','open','duty_due_ac',0,'duty_paid_ac',0,
      'recharge_due_ac',0,'recharge_paid_ac',0,'balance_ac',null
    );
  end if;

  select coalesce(setting_value,500) into v_recharge_due
  from public.area_economy_settings where setting_key='agbero_recharge_ac';
  v_recharge_due := greatest(0,coalesce(v_recharge_due,500));
  select coalesce(setting_value,0) into v_share_pct
  from public.area_economy_settings where setting_key='agbero_area_share_percent';
  v_share_pct := greatest(0,least(100,coalesce(v_share_pct,0)));

  insert into private.wallet_accounts(user_id,balance_ac) values(v_user,0)
  on conflict(user_id) do nothing;
  perform 1 from private.wallet_accounts where user_id=v_user for update;
  select balance_ac into v_balance from private.wallet_accounts where user_id=v_user;

  if v_recharge_due=0 or v_balance>=v_recharge_due then
    if v_recharge_due>0 then
      update private.wallet_accounts set balance_ac=balance_ac-v_recharge_due,updated_at=now()
      where user_id=v_user;
      insert into private.ac_ledger(from_user_id,amount_ac,transaction_type,note)
      values(v_user,v_recharge_due,'fee','Agbero entry recharge: '||v_territory.name);
      v_recharge_paid := v_recharge_due;
      v_balance := v_balance-v_recharge_due;
    end if;
  end if;

  if v_territory.stamp_duty_ac>0 and v_balance>=v_territory.stamp_duty_ac then
    v_duty_paid:=v_territory.stamp_duty_ac;
    v_area_share:=floor(v_duty_paid*v_share_pct/100.0)::bigint;
    v_owner_share:=v_duty_paid-v_area_share;
    update private.wallet_accounts set balance_ac=balance_ac-v_duty_paid,updated_at=now()
    where user_id=v_user;
    if v_owner_share>0 then
      insert into private.wallet_accounts(user_id,balance_ac) values(v_territory.owner_id,0)
      on conflict(user_id) do nothing;
      update private.wallet_accounts set balance_ac=balance_ac+v_owner_share,updated_at=now()
      where user_id=v_territory.owner_id;
      insert into private.ac_ledger(from_user_id,to_user_id,amount_ac,transaction_type,note)
      values(v_user,v_territory.owner_id,v_owner_share,'fee','Agbero stamp duty: '||v_territory.name);
    end if;
    if v_area_share>0 then
      insert into private.ac_ledger(from_user_id,amount_ac,transaction_type,note)
      values(v_user,v_area_share,'fee','AREA share of Agbero stamp duty: '||v_territory.name);
    end if;
    v_balance:=v_balance-v_duty_paid;
  end if;

  insert into public.agbero_memberships(
    territory_id,citizen_id,duty_due_ac,duty_paid_ac,recharge_due_ac,recharge_paid_ac
  ) values (
    p_territory_id,v_user,v_territory.stamp_duty_ac,v_duty_paid,
    v_recharge_due,v_recharge_paid
  ) returning id into v_membership;

  return jsonb_build_object(
    'membership_id',v_membership,'territory',v_territory.name,
    'access_mode','tollbound','duty_due_ac',v_territory.stamp_duty_ac,
    'duty_paid_ac',v_duty_paid,'recharge_due_ac',v_recharge_due,
    'recharge_paid_ac',v_recharge_paid,'balance_ac',v_balance
  );
end;
$function$;
revoke all on function public.agbero_enter_territory(uuid) from public, anon;
grant execute on function public.agbero_enter_territory(uuid) to authenticated;

create or replace function public.citizen_leave_agbero_territory(p_membership_id uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare
  v_membership public.agbero_memberships;
  v_mode text;
begin
  select m.* into v_membership
  from public.agbero_memberships m
  where m.id=p_membership_id and m.citizen_id=auth.uid() and m.status='inside'
  for update;
  if not found then raise exception 'This territory membership is no longer active.'; end if;

  select access_mode into v_mode from public.agbero_territories
  where id=v_membership.territory_id and active=true;
  if v_mode is null then raise exception 'This territory is unavailable.'; end if;

  if v_mode='tollbound' and (
    v_membership.duty_paid_ac<v_membership.duty_due_ac
    or v_membership.recharge_paid_ac<v_membership.recharge_due_ac
    or (v_membership.duty_paid_ac<v_membership.duty_due_ac and v_membership.noncash_obligation is not null and not v_membership.noncash_completed)
    or (v_membership.recharge_paid_ac<v_membership.recharge_due_ac and v_membership.recharge_obligation is not null and not v_membership.recharge_obligation_completed)
  ) then
    raise exception 'This is a tollbound territory. Settle the outstanding duty and recharge, or complete the agreed non-cash obligations, before leaving.';
  end if;

  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac
     and v_membership.recharge_obligation is not null
     and v_membership.recharge_obligation_completed then
    insert into public.debtless_survivor_awards(citizen_id,earned_at)
    values(v_membership.citizen_id,now()) on conflict(citizen_id) do nothing;
  end if;

  update public.agbero_memberships set status='released',released_at=now()
  where id=p_membership_id;
end;
$function$;
revoke all on function public.citizen_leave_agbero_territory(uuid) from public, anon;
grant execute on function public.citizen_leave_agbero_territory(uuid) to authenticated;

create or replace function public.owner_release_agbero_citizen(p_membership_id uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare
  v_membership public.agbero_memberships;
  v_mode text;
begin
  select m.* into v_membership
  from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id and m.status='inside' and t.owner_id=auth.uid()
  for update of m;
  if not found then raise exception 'Only the territory owner can release this citizen.'; end if;

  select access_mode into v_mode from public.agbero_territories
  where id=v_membership.territory_id;
  if v_mode='tollbound' and (
    v_membership.duty_paid_ac<v_membership.duty_due_ac
    or v_membership.recharge_paid_ac<v_membership.recharge_due_ac
    or (v_membership.noncash_obligation is not null and not v_membership.noncash_completed)
    or (v_membership.recharge_obligation is not null and not v_membership.recharge_obligation_completed)
  ) then
    raise exception 'This territory is tollbound. The citizen must settle their duties or complete the agreed non-cash obligations before release.';
  end if;

  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac
     and v_membership.recharge_obligation is not null
     and v_membership.recharge_obligation_completed then
    insert into public.debtless_survivor_awards(citizen_id,earned_at)
    values(v_membership.citizen_id,now()) on conflict(citizen_id) do nothing;
  end if;

  update public.agbero_memberships set status='released',released_at=now()
  where id=p_membership_id;
end;
$function$;
revoke all on function public.owner_release_agbero_citizen(uuid) from public, anon;
grant execute on function public.owner_release_agbero_citizen(uuid) to authenticated;

create or replace function public.start_area_territory_challenge(p_territory_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_id uuid;
  v_territory_name text;
  v_challenger_name text;
begin
  if v_user is null then raise exception 'Sign in to challenge a territory owner.'; end if;
  select name into v_territory_name from public.agbero_territories where id=p_territory_id and active=true for update;
  if not found then raise exception 'This territory is unavailable.'; end if;
  if not exists(select 1 from public.agbero_memberships
    where territory_id=p_territory_id and citizen_id=v_user and status='inside') then
    raise exception 'You must be inside this territory to challenge its owner.';
  end if;
  if exists(select 1 from public.agbero_territories where owner_id=v_user and active=true) then
    raise exception 'A citizen can hold only one active territory. Relinquish your current ground before challenging another owner.';
  end if;
  if exists(select 1 from public.area_territory_challenges
    where territory_id=p_territory_id and status='open') then
    raise exception 'A leadership challenge is already underway.';
  end if;
  if exists(select 1 from public.area_territory_challenges
    where territory_id=p_territory_id and challenger_id=v_user
      and status='resolved' and result='defended'
      and created_at>now()-interval '7 days') then
    raise exception 'You must wait seven days before starting another challenge here.';
  end if;
  insert into public.area_territory_challenges(territory_id,challenger_id)
  values(p_territory_id,v_user) returning id into v_id;
  select coalesce(display_name,username) into v_challenger_name from public.profiles where id=v_user;
  insert into public.area_chronicle_entries(title,body,entry_type,status,territory_id,created_by,published_at)
  values('A challenge has been called at '||v_territory_name,
    coalesce(v_challenger_name,'A citizen')||' has formally challenged the current leadership. The territory has 24 hours to decide whether power should change hands.',
    'decision','published',p_territory_id,v_user,now());
  return v_id;
exception when unique_violation then
  raise exception 'A leadership challenge is already underway.';
end;
$function$;
revoke all on function public.start_area_territory_challenge(uuid) from public, anon;
grant execute on function public.start_area_territory_challenge(uuid) to authenticated;

create or replace function public.cast_area_territory_challenge_vote(
  p_challenge_id uuid,
  p_support boolean
) returns void language plpgsql security definer set search_path = ''
as $function$
declare
  v_challenge public.area_territory_challenges;
begin
  if auth.uid() is null then raise exception 'Sign in to vote.'; end if;
  select * into v_challenge from public.area_territory_challenges
  where id=p_challenge_id and status='open' for update;
  if not found then raise exception 'This challenge is no longer open.'; end if;
  if v_challenge.closes_at<=now() then
    perform public.resolve_area_territory_challenge(p_challenge_id);
    raise exception 'Voting has closed. The result is now recorded.';
  end if;
  if auth.uid()=v_challenge.challenger_id then
    raise exception 'The challenger cannot vote in their own challenge.';
  end if;
  if not exists(select 1 from public.agbero_memberships
    where territory_id=v_challenge.territory_id and citizen_id=auth.uid() and status='inside') then
    raise exception 'Only citizens currently inside this territory can vote.';
  end if;
  insert into public.area_territory_challenge_votes(challenge_id,voter_id,support)
  values(p_challenge_id,auth.uid(),p_support);
  if p_support then
    update public.area_territory_challenges set support_votes=support_votes+1 where id=p_challenge_id;
  else
    update public.area_territory_challenges set oppose_votes=oppose_votes+1 where id=p_challenge_id;
  end if;
exception when unique_violation then
  raise exception 'Your vote has already been recorded.';
end;
$function$;
revoke all on function public.cast_area_territory_challenge_vote(uuid,boolean) from public, anon;
grant execute on function public.cast_area_territory_challenge_vote(uuid,boolean) to authenticated;

create or replace function public.resolve_area_territory_challenge(p_challenge_id uuid)
returns text language plpgsql security definer set search_path = ''
as $function$
declare
  v_challenge public.area_territory_challenges;
  v_eligible integer;
  v_votes integer;
  v_support integer;
  v_oppose integer;
  v_result text;
  v_territory_name text;
  v_challenger_name text;
begin
  select * into v_challenge from public.area_territory_challenges
  where id=p_challenge_id and status='open' for update;
  if not found then
    select result into v_result from public.area_territory_challenges where id=p_challenge_id;
    return v_result;
  end if;
  if v_challenge.closes_at>now() then raise exception 'This challenge is still open for voting.'; end if;

  select count(*)::integer into v_eligible from public.agbero_memberships
  where territory_id=v_challenge.territory_id and status='inside'
    and citizen_id<>v_challenge.challenger_id;
  select count(*) filter (where v.support)::integer,
         count(*) filter (where not v.support)::integer
  into v_support,v_oppose
  from public.area_territory_challenge_votes v
  join public.agbero_memberships m
    on m.citizen_id=v.voter_id and m.territory_id=v_challenge.territory_id and m.status='inside'
  where v.challenge_id=p_challenge_id and v.voter_id<>v_challenge.challenger_id;
  v_support:=coalesce(v_support,0);
  v_oppose:=coalesce(v_oppose,0);
  v_votes:=v_support+v_oppose;

  if v_eligible>0 and v_votes>=least(3,v_eligible)
     and v_support>v_oppose then
    v_result:='overthrown';
    update public.agbero_territories set owner_id=v_challenge.challenger_id
    where id=v_challenge.territory_id and active=true;
    update public.agbero_memberships set status='released',released_at=now()
    where territory_id=v_challenge.territory_id and citizen_id=v_challenge.challenger_id and status='inside';
  else
    v_result:='defended';
  end if;

  update public.area_territory_challenges
  set status='resolved',result=v_result,resolved_at=now(),support_votes=v_support,oppose_votes=v_oppose
  where id=p_challenge_id;

  select name into v_territory_name from public.agbero_territories where id=v_challenge.territory_id;
  select coalesce(display_name,username) into v_challenger_name
  from public.profiles where id=v_challenge.challenger_id;
  insert into public.area_chronicle_entries(
    title,body,entry_type,status,territory_id,created_by,published_at
  ) values (
    case when v_result='overthrown' then 'A new hand holds '||v_territory_name else 'The challenge at '||v_territory_name||' was defended' end,
    case when v_result='overthrown'
      then coalesce(v_challenger_name,'A citizen')||' won the citizens’ challenge and now holds the territory. The old order has changed.'
      else coalesce(v_challenger_name,'A citizen')||' challenged the territory leadership, but the vote did not meet the conditions for a change of owner.' end,
    'outcome','published',v_challenge.territory_id,v_challenge.challenger_id,now()
  );
  return v_result;
end;
$function$;
revoke all on function public.resolve_area_territory_challenge(uuid) from public, anon, authenticated;
grant execute on function public.resolve_area_territory_challenge(uuid) to authenticated;

create or replace function public.get_area_territory_challenge_status(p_territory_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_challenge public.area_territory_challenges;
  v_result text;
  v_vote boolean;
  v_username text;
begin
  select * into v_challenge from public.area_territory_challenges
  where territory_id=p_territory_id and status='open'
  order by created_at desc limit 1;
  if not found then
    select * into v_challenge from public.area_territory_challenges
    where territory_id=p_territory_id and status='resolved'
    order by resolved_at desc limit 1;
  end if;
  if v_challenge.id is null then return null; end if;
  select username into v_username from public.profiles where id=v_challenge.challenger_id;
  if auth.uid() is not null then
    select support into v_vote from public.area_territory_challenge_votes
    where challenge_id=v_challenge.id and voter_id=auth.uid();
  end if;
  return jsonb_build_object(
    'id',v_challenge.id,'challenger_username',v_username,
    'status',v_challenge.status,'result',v_challenge.result,
    'support_votes',v_challenge.support_votes,'oppose_votes',v_challenge.oppose_votes,
    'closes_at',v_challenge.closes_at,'my_vote',v_vote,
    'challenger_id',v_challenge.challenger_id
  );
end;
$function$;
revoke all on function public.get_area_territory_challenge_status(uuid) from public, anon;
grant execute on function public.get_area_territory_challenge_status(uuid) to authenticated;
