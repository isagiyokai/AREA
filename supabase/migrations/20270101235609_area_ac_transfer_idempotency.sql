alter table private.ac_ledger
  add column if not exists request_id uuid,
  add column if not exists request_payload jsonb;

create unique index if not exists ac_ledger_sender_request_id_uidx
  on private.ac_ledger (from_user_id, request_id)
  where request_id is not null and transaction_type = 'gift';

comment on column private.ac_ledger.request_id is
  'Client-generated idempotency key for a citizen AC transfer.';
comment on column private.ac_ledger.request_payload is
  'Normalized transfer details bound to the idempotency key; private ledger metadata.';

create or replace function public.transfer_ac_idempotent(
  p_recipient_username text,
  p_amount bigint,
  p_note text,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sender uuid := auth.uid();
  v_recipient uuid;
  v_recipient_username text;
  v_sender_balance bigint;
  v_ledger_id uuid;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 120), '');
  v_username text := lower(btrim(coalesce(p_recipient_username, '')));
  v_request_payload jsonb;
  v_existing record;
begin
  if v_sender is null then
    raise exception 'Sign in before sending AC.';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000000 then
    raise exception 'Enter an AC amount between 1 and 1,000,000,000.';
  end if;
  if p_recipient_username is null or length(btrim(p_recipient_username)) not between 3 and 24 then
    raise exception 'Enter a valid citizen username.';
  end if;

  if p_request_id is not null then
    v_request_payload := jsonb_build_object(
      'recipient_username', v_username,
      'amount_ac', p_amount,
      'note', v_note
    );

    select id, to_user_id, amount_ac, request_payload
      into v_existing
      from private.ac_ledger
      where from_user_id = v_sender
        and request_id = p_request_id
        and transaction_type = 'gift';

    if found then
      if v_existing.request_payload is distinct from v_request_payload then
        raise exception 'This transfer request has already been used for different details.';
      end if;
      select balance_ac into v_sender_balance
        from private.wallet_accounts where user_id = v_sender;
      select username into v_recipient_username
        from public.profiles where id = v_existing.to_user_id;
      return jsonb_build_object(
        'transaction_id', v_existing.id,
        'amount_ac', v_existing.amount_ac,
        'balance_ac', coalesce(v_sender_balance, 0),
        'recipient_username', coalesce(v_recipient_username, 'deleted_citizen')
      );
    end if;
  end if;

  select id, username
    into v_recipient, v_recipient_username
    from public.profiles
    where username = v_username;

  if v_recipient is null then
    raise exception 'That citizen could not be found.';
  end if;
  if v_recipient = v_sender then
    raise exception 'You cannot send AC to yourself.';
  end if;

  insert into private.wallet_accounts(user_id, balance_ac)
    values (v_sender, 0), (v_recipient, 0)
    on conflict (user_id) do nothing;

  perform 1
    from private.wallet_accounts
    where user_id in (v_sender, v_recipient)
    order by user_id
    for update;

  if p_request_id is not null then
    select id, to_user_id, amount_ac, request_payload
      into v_existing
      from private.ac_ledger
      where from_user_id = v_sender
        and request_id = p_request_id
        and transaction_type = 'gift'
      for update;

    if found then
      if v_existing.request_payload is distinct from v_request_payload then
        raise exception 'This transfer request has already been used for different details.';
      end if;
      select balance_ac into v_sender_balance
        from private.wallet_accounts where user_id = v_sender;
      select username into v_recipient_username
        from public.profiles where id = v_existing.to_user_id;
      return jsonb_build_object(
        'transaction_id', v_existing.id,
        'amount_ac', v_existing.amount_ac,
        'balance_ac', coalesce(v_sender_balance, 0),
        'recipient_username', coalesce(v_recipient_username, 'deleted_citizen')
      );
    end if;
  end if;

  select balance_ac into v_sender_balance
    from private.wallet_accounts where user_id = v_sender;

  if v_sender_balance < p_amount then
    raise exception 'Not enough AC. Your wallet has % AC.', v_sender_balance;
  end if;

  update private.wallet_accounts
    set balance_ac = balance_ac - p_amount, updated_at = now()
    where user_id = v_sender;

  update private.wallet_accounts
    set balance_ac = balance_ac + p_amount, updated_at = now()
    where user_id = v_recipient;

  insert into private.ac_ledger(
    from_user_id, to_user_id, amount_ac, transaction_type, note, request_id, request_payload
  )
  values (
    v_sender, v_recipient, p_amount, 'gift', v_note, p_request_id,
    case when p_request_id is null then null else v_request_payload end
  )
  returning id into v_ledger_id;

  return jsonb_build_object(
    'transaction_id', v_ledger_id,
    'amount_ac', p_amount,
    'balance_ac', v_sender_balance - p_amount,
    'recipient_username', v_recipient_username
  );
end;
$function$;

create or replace function public.transfer_ac(
  p_recipient_username text,
  p_amount bigint,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  return public.transfer_ac_idempotent(p_recipient_username, p_amount, p_note, null);
end;
$function$;

revoke all on function public.transfer_ac_idempotent(text, bigint, text, uuid) from public, anon;
grant execute on function public.transfer_ac_idempotent(text, bigint, text, uuid) to authenticated;
revoke all on function public.transfer_ac(text, bigint, text) from public, anon;
grant execute on function public.transfer_ac(text, bigint, text) to authenticated;
