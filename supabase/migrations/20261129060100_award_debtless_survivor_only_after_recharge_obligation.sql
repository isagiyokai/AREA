-- The existing trigger used the old "zero stamp duty" rule. Debtless
-- Survivor now means the citizen completed the non-cash recharge obligation.
create or replace function private.record_debtless_survivor()
returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
  if old.status='inside' and new.status='released'
     and new.recharge_paid_ac<new.recharge_due_ac
     and new.recharge_obligation is not null
     and new.recharge_obligation_completed then
    insert into public.debtless_survivor_awards(citizen_id,earned_at)
    values(new.citizen_id,new.released_at)
    on conflict(citizen_id) do nothing;
  end if;
  return new;
end;
$function$;
