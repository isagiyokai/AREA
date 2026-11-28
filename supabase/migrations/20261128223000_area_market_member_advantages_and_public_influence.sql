-- AREA Market member pricing and public social influence recognition.
-- Discounts are class-based with a small earned-grade increment; they are not cash yield.
create or replace function private.area_market_discount_bps(p_user_id uuid)
returns integer language sql stable security definer set search_path=''
as $$
 with citizen as (
  select p.area_class,p.area_grade,t.grade_title as entry_grade
  from public.profiles p left join public.area_entry_tiers t on t.tier_key=p.area_entry_tier where p.id=p_user_id
 ), ladder as (
  select c.*,
   case c.area_class when 'slums' then array['Street Rookie','Survivor','Street Material','Landlord','Made Man']::text[]
    when 'lapo' then array['Hustler','Plug','Chairman','Big Boy','Senior Man']::text[]
    when 'nepo' then array['Baby','Big Man','Oga','Odogwu','Billionaire']::text[] else array[]::text[] end grades,
   case c.area_class when 'slums' then 0 when 'lapo' then 500 when 'nepo' then 1000 else 0 end base_bps
  from citizen c
 ), calculated as (
  select base_bps+least(400,greatest(0,
   coalesce(array_position(grades,area_grade),1)-coalesce(array_position(grades,entry_grade),array_position(grades,area_grade),1)
  )*100) as discount_bps from ladder
 )
 select coalesce((select least(1800,discount_bps) from calculated),0);
$$;
revoke all on function private.area_market_discount_bps(uuid) from public,anon,authenticated;

create or replace function public.get_market_member_benefits()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid();v_profile public.profiles;v_base integer:=0;v_bonus integer:=0;v_total integer:=0;
begin
 if v_user is null then raise exception 'Sign in to view your member pricing.'; end if;
 select * into v_profile from public.profiles p where p.id=v_user;
 if v_profile.id is null then raise exception 'Citizen profile not found.'; end if;
 v_base:=case v_profile.area_class when 'slums' then 0 when 'lapo' then 500 when 'nepo' then 1000 else 0 end;
 v_total:=private.area_market_discount_bps(v_user);v_bonus:=greatest(0,v_total-v_base);
 return jsonb_build_object('area_class',v_profile.area_class,'area_grade',v_profile.area_grade,
  'base_discount_bps',v_base,'grade_bonus_bps',v_bonus,'discount_bps',v_total,
  'discount_percent',round(v_total::numeric/100,2));
end;$function$;
revoke all on function public.get_market_member_benefits() from public,anon;
grant execute on function public.get_market_member_benefits() to authenticated;

create or replace function public.purchase_market_item(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid();v_item public.area_market_items;v_balance bigint;v_next bigint;
 v_inventory_id uuid;v_discount_bps integer:=0;v_discount_ac bigint:=0;v_payable bigint:=0;
begin
 if v_user is null then raise exception 'Sign in to shop in AREA Market.'; end if;
 select * into v_item from public.area_market_items where id=p_item_id and active=true for share;
 if v_item.id is null then raise exception 'This item is not available.'; end if;
 if exists(select 1 from public.citizen_inventory where user_id=v_user and item_id=p_item_id) then raise exception 'You already own this item.'; end if;
 v_discount_bps:=private.area_market_discount_bps(v_user);
 v_payable:=greatest(0,floor(v_item.price_ac::numeric*(10000-v_discount_bps)/10000)::bigint);
 v_discount_ac:=v_item.price_ac-v_payable;
 insert into private.wallet_accounts(user_id,balance_ac) values(v_user,0) on conflict(user_id) do nothing;
 perform 1 from private.wallet_accounts where user_id=v_user for update;
 select balance_ac into v_balance from private.wallet_accounts where user_id=v_user;
 if v_balance<v_payable then raise exception 'Your member price is % AC. Your wallet has % AC.',v_payable,v_balance; end if;
 v_next:=v_balance-v_payable;
 update private.wallet_accounts set balance_ac=v_next,updated_at=now() where user_id=v_user;
 insert into public.citizen_inventory(user_id,item_id) values(v_user,p_item_id) returning id into v_inventory_id;
 insert into private.ac_ledger(from_user_id,amount_ac,transaction_type,note)
 values(v_user,v_payable,'purchase','AREA Market: '||v_item.name||case when v_discount_ac>0 then ' (member discount '||v_discount_ac::text||' AC)' else '' end);
 return jsonb_build_object('inventory_id',v_inventory_id,'item_name',v_item.name,'list_price_ac',v_item.price_ac,
  'discount_ac',v_discount_ac,'discount_bps',v_discount_bps,'amount_ac',v_payable,'balance_ac',v_next);
end;$function$;
revoke all on function public.purchase_market_item(uuid) from public,anon;
grant execute on function public.purchase_market_item(uuid) to authenticated;

create or replace view public.area_citizen_influence as
with follower_stats as (
 select followed_id as user_id,count(*)::integer as followers from public.follows group by followed_id
), response_stats as (
 select p.author_id as user_id,count(r.id)::integer as replies_received,count(distinct r.author_id)::integer as distinct_responders
 from public.posts p join public.replies r on r.post_id=p.id and r.author_id<>p.author_id group by p.author_id
), educated_stats as (
 select p.author_id as user_id,count(distinct r.user_id)::integer as educated_endorsements
 from public.posts p join public.post_reactions r on r.post_id=p.id and r.reaction_type='educated' and r.user_id<>p.author_id group by p.author_id
), achievement_stats as (
 select user_id,count(*)::integer as achievements from public.citizen_achievements group by user_id
), scored as (
 select p.id as user_id,p.username,p.display_name,p.area_class,p.area_grade,
  coalesce(f.followers,0) as followers,coalesce(r.replies_received,0) as replies_received,
  coalesce(r.distinct_responders,0) as distinct_responders,
  coalesce(e.educated_endorsements,0) as educated_endorsements,coalesce(a.achievements,0) as achievements,
  coalesce(f.followers,0)*2+coalesce(r.replies_received,0)*2+coalesce(r.distinct_responders,0)*4+
  coalesce(e.educated_endorsements,0)*5+coalesce(a.achievements,0)*4 as influence_points
 from public.profiles p left join follower_stats f on f.user_id=p.id
 left join response_stats r on r.user_id=p.id left join educated_stats e on e.user_id=p.id
 left join achievement_stats a on a.user_id=p.id
)
select *,rank() over(order by influence_points desc,distinct_responders desc,educated_endorsements desc) as influence_rank,
 case when influence_points>=100 then 'Community pillar' when influence_points>=50 then 'Recognised voice'
  when influence_points>=20 then 'Growing influence' else 'Emerging voice' end as influence_title
from scored;
grant select on public.area_citizen_influence to anon,authenticated;
