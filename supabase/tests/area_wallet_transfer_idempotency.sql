-- Controlled transaction-only regression for AC transfer idempotency.
-- Run against a database with at least two profiles. Every wallet/ledger mutation is rolled back.
begin;
do $test$
declare
  v_sender uuid;
  v_recipient uuid;
  v_recipient_username text;
  v_request_id uuid := gen_random_uuid();
  v_first jsonb;
  v_second jsonb;
  v_third jsonb;
  v_legacy jsonb;
  v_count bigint;
  v_sender_balance bigint;
  v_recipient_balance bigint;
  v_security_definer boolean;
  v_function_config text[];
begin
  if has_function_privilege('anon','public.transfer_ac_idempotent(text,bigint,text,uuid)','EXECUTE') then
    raise exception 'Anonymous role must not execute the transfer RPC.';
  end if;
  if not has_function_privilege('authenticated','public.transfer_ac_idempotent(text,bigint,text,uuid)','EXECUTE') then
    raise exception 'Authenticated role must execute the transfer RPC.';
  end if;
  select prosecdef,proconfig into v_security_definer,v_function_config
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='transfer_ac_idempotent';
  if not v_security_definer or not (v_function_config @> array['search_path=""']) then
    raise exception 'Transfer RPC must be SECURITY DEFINER with an empty search_path.';
  end if;

  select id into v_sender from public.profiles order by id limit 1;
  select id,username into v_recipient,v_recipient_username
    from public.profiles where id<>v_sender order by id limit 1;
  if v_sender is null or v_recipient is null then
    raise exception 'Idempotency test requires two existing profiles.';
  end if;

  insert into private.wallet_accounts(user_id,balance_ac)
    values (v_sender,1000),(v_recipient,0)
    on conflict (user_id) do update set balance_ac=excluded.balance_ac,updated_at=now();
  perform set_config('request.jwt.claim.sub',v_sender::text,true);

  v_first:=public.transfer_ac_idempotent(v_recipient_username,100,'retry test',v_request_id);
  v_second:=public.transfer_ac_idempotent(v_recipient_username,100,'retry test',v_request_id);
  if v_first->>'transaction_id' is distinct from v_second->>'transaction_id' then
    raise exception 'Retry returned a different transfer ID.';
  end if;
  select count(*) into v_count from private.ac_ledger
    where from_user_id=v_sender and request_id=v_request_id and transaction_type='gift';
  if v_count<>1 then raise exception 'Idempotent retry created more than one ledger row.'; end if;
  select balance_ac into v_sender_balance from private.wallet_accounts where user_id=v_sender;
  select balance_ac into v_recipient_balance from private.wallet_accounts where user_id=v_recipient;
  if v_sender_balance<>900 or v_recipient_balance<>100 then
    raise exception 'Idempotent retry changed wallet balances more than once.';
  end if;

  begin
    perform public.transfer_ac_idempotent(v_recipient_username,101,'retry test',v_request_id);
    raise exception 'Expected request-payload mismatch rejection.';
  exception when others then
    if sqlerrm='Expected request-payload mismatch rejection.' then raise; end if;
  end;
  select count(*) into v_count from private.ac_ledger
    where from_user_id=v_sender and request_id=v_request_id and transaction_type='gift';
  if v_count<>1 then raise exception 'Mismatched retry created another ledger row.'; end if;

  v_third:=public.transfer_ac_idempotent(v_recipient_username,50,'second transfer',gen_random_uuid());
  v_legacy:=public.transfer_ac(v_recipient_username,10,'legacy wrapper');
  select balance_ac into v_sender_balance from private.wallet_accounts where user_id=v_sender;
  select balance_ac into v_recipient_balance from private.wallet_accounts where user_id=v_recipient;
  if v_sender_balance<>840 or v_recipient_balance<>160 then
    raise exception 'Distinct and legacy transfers did not debit/credit expected amounts.';
  end if;
  if v_third->>'transaction_id' is null or v_legacy->>'transaction_id' is null then
    raise exception 'New or legacy transfer did not return a transaction ID.';
  end if;
end;
$test$;
rollback;
