create or replace function public.resume_previous_cycle(current_id text, previous_id text, include_income boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  current_cycle public.cycles%rowtype;
  previous_cycle public.cycles%rowtype;
begin
  if owner_id is null then
    raise exception 'Sign in before resuming a cycle.';
  end if;

  select * into current_cycle from public.cycles
    where user_id = owner_id order by created_at desc limit 1 for update;
  select * into previous_cycle from public.cycles
    where user_id = owner_id order by created_at desc offset 1 limit 1 for update;

  if current_cycle.id is null or previous_cycle.id is null
    or current_cycle.id::text is distinct from current_id
    or previous_cycle.id::text is distinct from previous_id then
    raise exception 'Your cycles changed. Refresh and try again.';
  end if;

  update public.transactions set cycle_id = previous_cycle.id
    where user_id = owner_id and cycle_id::text = current_id;
  update public.cycles set
    end_date = greatest(previous_cycle.end_date, current_cycle.end_date),
    income = previous_cycle.income + case when include_income then current_cycle.income else 0 end
    where user_id = owner_id and id = previous_cycle.id;
  delete from public.cycles where user_id = owner_id and id = current_cycle.id;
end;
$$;

revoke execute on function public.resume_previous_cycle(text, text, boolean) from public, anon;
grant execute on function public.resume_previous_cycle(text, text, boolean) to authenticated;
