create policy "Wallet accounts are server managed only"
on private.wallet_accounts
for all
to public
using (false)
with check (false);
