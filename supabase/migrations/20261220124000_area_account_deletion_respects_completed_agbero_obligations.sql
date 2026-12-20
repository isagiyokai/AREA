-- Account deletion must use the same completed-obligation settlement rules as territory exit.
create or replace function public.get_my_account_deletion_preflight()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_blockers text[] := array[]::text[];
  v_storage_count integer := 0;
  v_balance numeric := 0;
begin
  if v_user_id is null then
    raise exception 'Sign in to manage account deletion.';
  end if;

  if exists (select 1 from private.area_admins aa where aa.user_id = v_user_id) then
    v_blockers := array_append(v_blockers, 'Administrator access must be transferred or removed first.');
  end if;

  select coalesce(wa.balance_ac, 0) into v_balance
  from private.wallet_accounts wa where wa.user_id = v_user_id;
  if coalesce(v_balance, 0) <> 0 then
    v_blockers := array_append(v_blockers, 'Your AC balance must be settled to zero before deletion.');
  end if;

  if exists (select 1 from public.agbero_territories t where t.owner_id = v_user_id) then
    v_blockers := array_append(v_blockers, 'Transfer ownership of every territory you own first.');
  end if;

  if exists (select 1 from public.area_communities c where c.created_by = v_user_id) then
    v_blockers := array_append(v_blockers, 'Transfer ownership of every community you created first.');
  end if;

  if exists (
    select 1
    from public.agbero_memberships m
    join public.agbero_territories t on t.id = m.territory_id
    where m.citizen_id = v_user_id
      and m.status = 'inside'
      and t.access_mode = 'tollbound'
      and (
        (m.duty_due_ac > m.duty_paid_ac and m.noncash_obligation is null)
        or (m.noncash_obligation is not null and not m.noncash_completed)
        or (m.recharge_due_ac > m.recharge_paid_ac and m.recharge_obligation is null)
        or (m.recharge_obligation is not null and not m.recharge_obligation_completed)
      )
  ) then
    v_blockers := array_append(v_blockers, 'Set the territory to open or settle your outstanding Agbero obligations before deletion.');
  end if;

  if exists (
    select 1 from public.community_cases cc
    where cc.status = 'voting'
      and (cc.opened_by = v_user_id or cc.reporter_id = v_user_id or cc.target_user_id = v_user_id or cc.offended_user_id = v_user_id)
  ) then
    v_blockers := array_append(v_blockers, 'Wait until every active Wolves case involving you is resolved.');
  end if;

  if exists (
    select 1
    from public.community_case_votes cv
    join public.community_cases cc on cc.id = cv.case_id
    where cc.status = 'voting' and cv.voter_id = v_user_id
  ) or exists (
    select 1
    from public.community_case_witness_reports wr
    join public.community_cases cc on cc.id = wr.case_id
    where cc.status = 'voting' and wr.reporter_id = v_user_id
  ) or exists (
    select 1
    from public.community_case_witness_votes wv
    join public.community_cases cc on cc.id = wv.case_id
    where cc.status = 'voting' and wv.voter_id = v_user_id
  ) then
    v_blockers := array_append(v_blockers, 'Finish every active Wolves witness review or jury vote you are participating in.');
  end if;

  if exists (
    select 1 from public.argument_challenges ac
    where ac.status in ('pending', 'active')
      and (ac.challenger_id = v_user_id or ac.challenged_id = v_user_id)
  ) then
    v_blockers := array_append(v_blockers, 'Close or wait for your active Gbas Gbos exchanges.');
  end if;

  if exists (
    select 1 from public.area_territory_challenges tc
    where tc.status = 'open' and tc.challenger_id = v_user_id
  ) or exists (
    select 1
    from public.area_territory_challenge_votes tv
    join public.area_territory_challenges tc on tc.id = tv.challenge_id
    where tc.status = 'open' and tv.voter_id = v_user_id
  ) then
    v_blockers := array_append(v_blockers, 'Wait until territory leadership challenges you are involved in have resolved.');
  end if;

  if exists (
    select 1 from private.area_payment_orders po
    where po.user_id = v_user_id and po.status = 'pending'
  ) then
    v_blockers := array_append(v_blockers, 'Wait for your pending payment to settle or fail.');
  end if;

  select count(*)::integer into v_storage_count
  from storage.objects o
  where o.owner_id = v_user_id::text;

  return jsonb_build_object(
    'ok', cardinality(v_blockers) = 0,
    'blockers', to_jsonb(v_blockers),
    'storage_objects', v_storage_count
  );
end;
$function$;
revoke all on function public.get_my_account_deletion_preflight() from public, anon;
grant execute on function public.get_my_account_deletion_preflight() to authenticated;
