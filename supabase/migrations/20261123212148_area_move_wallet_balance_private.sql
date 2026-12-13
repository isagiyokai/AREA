alter table public.profiles drop column ac_balance;

create table private.wallet_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance_ac bigint not null default 0 check (balance_ac >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

revoke all on private.wallet_accounts from public, anon, authenticated;
create index replies_author_id_idx on public.replies(author_id);
