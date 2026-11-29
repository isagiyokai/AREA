-- Allow the AREA owner to configure the per-entry Agbero recharge.
create or replace function public.admin_update_area_economy_setting(p_key text,p_value bigint)
returns void language plpgsql security definer set search_path to ''
as $function$
begin
  if not public.is_area_admin() then raise exception 'Owner access required.'; end if;
  if p_key not in(
    'gbas_gbos_level_2_cost_ac','gbas_gbos_level_3_cost_ac','ac_per_ngn',
    'agbero_default_stamp_duty_ac','agbero_recharge_ac','agbero_area_share_percent',
    'community_penance_area_share_percent','community_forgiveness_return_fee_ac',
    'community_penance_fee_ac'
  ) then raise exception 'Unknown economy setting.'; end if;
  if p_value is null or p_value<0 or p_value>1000000000000 then
    raise exception 'Enter a valid non-negative value.';
  end if;
  if p_key in('agbero_area_share_percent','community_penance_area_share_percent') and p_value>100 then
    raise exception 'Share percentages must be between 0 and 100.';
  end if;
  if p_key='ac_per_ngn' and p_value>1000000 then
    raise exception 'AC per naira is outside the supported range.';
  end if;
  if p_key='agbero_recharge_ac' and p_value>1000000000 then
    raise exception 'Agbero recharge is outside the supported range.';
  end if;
  insert into public.area_economy_settings(setting_key,setting_value,updated_at)
  values(p_key,p_value,now())
  on conflict(setting_key) do update set setting_value=excluded.setting_value,updated_at=now();
end;
$function$;
