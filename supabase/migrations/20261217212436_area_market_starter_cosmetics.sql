-- Add low-cost cosmetic choices so every class can participate in the AC market.
-- These items are visual only; they do not change influence, votes, privileges or grade progression.

insert into public.area_market_items
  (slug, name, description, category, price_ac, active)
values
  ('small-change', 'Small Change', 'A small mark, but it is yours. Your first little piece of AREA.', 'profile_stamp', 5, true),
  ('market-tag', 'Market Tag', 'A nameplate with the character of the street''s everyday trade.', 'nameplate', 500, true),
  ('concrete-line', 'Concrete Line', 'A clean, hard-edged frame for a profile that speaks plainly.', 'profile_frame', 1000, true),
  ('night-route', 'Night Route', 'A quiet, dark backdrop for the ones who move after the city slows down.', 'profile_backdrop', 2500, true)
on conflict (slug) do update
set name = excluded.name,
    description = excluded.description,
    category = excluded.category,
    price_ac = excluded.price_ac,
    active = true;
