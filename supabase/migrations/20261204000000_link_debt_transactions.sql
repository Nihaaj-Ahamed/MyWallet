alter table public.transactions
  add column if not exists debt_id uuid;

create index if not exists idx_transactions_debt_id
  on public.transactions (debt_id)
  where debt_id is not null;
