do $market$
declare
  v_count integer;
  v_price bigint;
  v_category text;
begin
  select count(*) into v_count
  from public.area_market_items
  where slug in ('small-change','market-tag','concrete-line','night-route');
  if v_count <> 4 then
    raise exception 'Expected four low-cost starter cosmetics, found %.', v_count;
  end if;

  select price_ac,category into v_price,v_category
  from public.area_market_items where slug='small-change';
  if v_price <> 5 or v_category <> 'profile_stamp' then
    raise exception 'Small Change must cost 5 AC and be a profile stamp.';
  end if;

  select price_ac,category into v_price,v_category
  from public.area_market_items where slug='market-tag';
  if v_price <> 500 or v_category <> 'nameplate' then
    raise exception 'Market Tag must cost 500 AC and be a nameplate.';
  end if;

  select price_ac,category into v_price,v_category
  from public.area_market_items where slug='concrete-line';
  if v_price <> 1000 or v_category <> 'profile_frame' then
    raise exception 'Concrete Line must cost 1,000 AC and be a profile frame.';
  end if;

  select price_ac,category into v_price,v_category
  from public.area_market_items where slug='night-route';
  if v_price <> 2500 or v_category <> 'profile_backdrop' then
    raise exception 'Night Route must cost 2,500 AC and be a profile backdrop.';
  end if;

  select count(*) into v_count
  from public.area_market_items
  where slug in ('street-frame','yard-mark','ink-nameplate','after-hours');
  if v_count <> 4 then
    raise exception 'Existing market catalog items were removed or changed.';
  end if;

  select count(*) into v_count
  from public.area_market_items
  where active is false and slug in ('small-change','market-tag','concrete-line','night-route');
  if v_count <> 0 then
    raise exception 'All starter cosmetics must be active.';
  end if;
end;
$market$;
