create table public.area_market_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  category text not null check (category in ('profile_frame','profile_stamp','nameplate','profile_backdrop')),
  price_ac bigint not null check (price_ac >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.area_market_items(slug,name,description,category,price_ac,active) values
 ('street-frame','Street Frame','Original profile frame.','profile_frame',5000,true),
 ('yard-mark','Yard Mark','Original street stamp.','profile_stamp',7500,true),
 ('ink-nameplate','Ink Nameplate','Original nameplate.','nameplate',10000,true),
 ('after-hours','After Hours','Original backdrop.','profile_backdrop',15000,true);
