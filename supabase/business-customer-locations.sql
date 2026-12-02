-- MotoMAX: İşletmeye özel müşteri adres/konum hafızası
-- Supabase SQL Editor içinde bu dosyanın tamamını bir kez çalıştırın.
create table if not exists public.business_customer_locations (
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_phone text not null check (customer_phone ~ '^05[0-9]{9}$'),
  delivery_address text not null,
  delivery_latitude double precision,
  delivery_longitude double precision,
  updated_at timestamptz not null default now(),
  primary key (business_id, customer_phone),
  constraint business_customer_location_coordinates_check check (
    (delivery_latitude is null and delivery_longitude is null)
    or
    (delivery_latitude between -90 and 90 and delivery_longitude between -180 and 180)
  )
);
create index if not exists business_customer_locations_phone_idx
  on public.business_customer_locations(customer_phone);
alter table public.business_customer_locations enable row level security;
drop policy if exists "business_customer_locations_owner_all" on public.business_customer_locations;
create policy "business_customer_locations_owner_all"
on public.business_customer_locations
for all to authenticated
using (
  public.current_role() = 'business'
  and exists (
    select 1 from public.businesses b
    where b.id = business_customer_locations.business_id
      and b.profile_id = (select auth.uid())
  )
)
with check (
  public.current_role() = 'business'
  and exists (
    select 1 from public.businesses b
    where b.id = business_customer_locations.business_id
      and b.profile_id = (select auth.uid())
  )
);
revoke all on table public.business_customer_locations from anon, authenticated;
grant select, insert, update on table public.business_customer_locations to authenticated;
