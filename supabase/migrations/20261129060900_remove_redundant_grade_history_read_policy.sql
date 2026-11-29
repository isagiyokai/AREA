-- The public SELECT policy already includes authenticated users; the own-row
-- policy was redundant and caused overlapping permissive-policy warnings.
drop policy if exists "Citizens can read own grade history"
  on public.area_grade_promotion_history;
