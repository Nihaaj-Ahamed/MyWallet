create table if not exists public.day_cycle_deductions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cycle_id text not null,
  date date not null,
  amount numeric not null check (amount > 0),
  description text,
  mode text not null default 'quick' check (mode in ('quick', 'custom')),
  created_at timestamptz not null default now()
);

create index if not exists day_cycle_deductions_user_cycle_date_idx
  on public.day_cycle_deductions (user_id, cycle_id, date);

alter table public.day_cycle_deductions enable row level security;

drop policy if exists "day_cycle_deductions_select_own" on public.day_cycle_deductions;
create policy "day_cycle_deductions_select_own" on public.day_cycle_deductions
  for select using (auth.uid() = user_id);

drop policy if exists "day_cycle_deductions_insert_own" on public.day_cycle_deductions;
create policy "day_cycle_deductions_insert_own" on public.day_cycle_deductions
  for insert with check (auth.uid() = user_id);

drop policy if exists "day_cycle_deductions_update_own" on public.day_cycle_deductions;
create policy "day_cycle_deductions_update_own" on public.day_cycle_deductions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "day_cycle_deductions_delete_own" on public.day_cycle_deductions;
create policy "day_cycle_deductions_delete_own" on public.day_cycle_deductions
  for delete using (auth.uid() = user_id);
