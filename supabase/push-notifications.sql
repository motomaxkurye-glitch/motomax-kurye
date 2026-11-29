-- MotoMAX arka plan Web Push abonelikleri
-- Supabase SQL Editor'de bir kez çalıştırın.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists "users_read_own_push_subscriptions" on public.push_subscriptions;
create policy "users_read_own_push_subscriptions"
  on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "users_insert_own_push_subscriptions" on public.push_subscriptions;
create policy "users_insert_own_push_subscriptions"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "users_update_own_push_subscriptions" on public.push_subscriptions;
create policy "users_update_own_push_subscriptions"
  on public.push_subscriptions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "users_delete_own_push_subscriptions" on public.push_subscriptions;
create policy "users_delete_own_push_subscriptions"
  on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
