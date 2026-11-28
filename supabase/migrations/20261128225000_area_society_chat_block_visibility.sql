-- Apply the existing bidirectional block check through the SECURITY DEFINER helper.
-- The helper can see either side of a block even though citizens can only list their own block rows.
drop policy if exists "Authenticated citizens read society chat" on public.area_society_chat_messages;
create policy "Authenticated citizens read society chat" on public.area_society_chat_messages
 for select to authenticated using (
  sender_id=(select auth.uid()) or public.can_exchange_messages(sender_id)
 );
