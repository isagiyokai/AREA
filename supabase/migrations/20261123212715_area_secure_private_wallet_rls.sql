alter table private.wallet_accounts enable row level security;
revoke all on private.wallet_accounts from public, anon, authenticated;
