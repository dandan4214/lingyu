-- Cloud beta state is owned by the authenticated Supabase user. No service role
-- credential is needed on a collection device.
create table public.cloud_account_states (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  revision bigint not null default 0 check (revision >= 0),
  state jsonb not null check (jsonb_typeof(state) = 'object')
);

alter table public.cloud_account_states enable row level security;
revoke all on public.cloud_account_states from public, anon, authenticated;
grant select, insert on public.cloud_account_states to authenticated;
grant update (revision, state) on public.cloud_account_states to authenticated;

create policy cloud_account_read_own on public.cloud_account_states
  for select to authenticated using (auth.uid() = user_id);
create policy cloud_account_insert_own on public.cloud_account_states
  for insert to authenticated with check (auth.uid() = user_id);
create policy cloud_account_update_own on public.cloud_account_states
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
