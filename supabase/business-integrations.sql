-- MotoMAX işletme paneli platform entegrasyon talepleri
-- Supabase Dashboard > SQL Editor bölümünde bir kez çalıştırın.
create table if not exists public.business_integration_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  platform text not null check (platform in ('yemeksepeti','trendyol_yemek','getir_yemek','migros_yemek','pos_api')),
  status text not null default 'requested' check (status in ('requested','reviewing','connected','rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, platform)
);
create index if not exists business_integration_requests_business_idx
  on public.business_integration_requests (business_id, created_at desc);
alter table public.business_integration_requests enable row level security;
drop policy if exists "business_read_own_integration_requests" on public.business_integration_requests;
create policy "business_read_own_integration_requests"
  on public.business_integration_requests for select to authenticated
  using (business_id in (select b.id from public.businesses b where b.profile_id = (select auth.uid())) or public.current_role() = 'admin');
drop policy if exists "business_create_own_integration_requests" on public.business_integration_requests;
create policy "business_create_own_integration_requests"
  on public.business_integration_requests for insert to authenticated
  with check (public.current_role() = 'business' and status = 'requested' and business_id in (select b.id from public.businesses b where b.profile_id = (select auth.uid())));
drop policy if exists "admin_update_integration_requests" on public.business_integration_requests;
create policy "admin_update_integration_requests"
  on public.business_integration_requests for update to authenticated
  using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
revoke all on public.business_integration_requests from anon;
grant select, insert on public.business_integration_requests to authenticated;
grant update on public.business_integration_requests to authenticated;
