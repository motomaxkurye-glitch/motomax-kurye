-- Yemeksepeti sipariş webhook alımı ve işletme eşleştirmesi
create table if not exists public.yemeksepeti_vendor_mappings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  vendor_id text not null unique,
  chain_id text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, vendor_id)
);
create table if not exists public.external_platform_orders (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  external_order_id text not null,
  vendor_id text,
  business_id uuid references public.businesses(id) on delete set null,
  platform_status text,
  order_code text,
  transport_type text,
  order_type text,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, external_order_id)
);
create index if not exists external_platform_orders_business_idx
  on public.external_platform_orders (business_id, received_at desc);
alter table public.yemeksepeti_vendor_mappings enable row level security;
alter table public.external_platform_orders enable row level security;
drop policy if exists "admin_manage_yemeksepeti_mappings" on public.yemeksepeti_vendor_mappings;
create policy "admin_manage_yemeksepeti_mappings"
  on public.yemeksepeti_vendor_mappings for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');
drop policy if exists "business_read_own_external_orders" on public.external_platform_orders;
create policy "business_read_own_external_orders"
  on public.external_platform_orders for select to authenticated
  using (
    public.current_role() = 'admin'
    or business_id in (select b.id from public.businesses b where b.profile_id = (select auth.uid()))
  );
revoke all on public.yemeksepeti_vendor_mappings from anon, authenticated;
grant select, insert, update, delete on public.yemeksepeti_vendor_mappings to authenticated;
revoke all on public.external_platform_orders from anon, authenticated;
grant select on public.external_platform_orders to authenticated;
