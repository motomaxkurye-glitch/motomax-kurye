-- MotoMAX Kurye: Supabase başlangıç şeması
-- Supabase SQL Editor içinde bir kez çalıştırın.
-- Parola saklamayın: kimlik doğrulama Supabase Auth tarafından yönetilir.

create extension if not exists pgcrypto;

create type public.account_role as enum ('admin', 'business', 'courier');
create type public.account_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.order_status as enum ('new', 'assigned', 'picked_up', 'delivered', 'cancelled');
create type public.payment_type as enum ('business_pays', 'customer_pays', 'cash_on_delivery');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text not null unique,
  role public.account_role not null check (role <> 'admin'),
  status public.account_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  business_name text not null,
  address text not null,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  business_id uuid not null references public.businesses(id),
  courier_id uuid references public.profiles(id),
  customer_name text not null,
  customer_phone text not null,
  pickup_address text not null,
  delivery_address text not null,
  package_description text,
  payment_type public.payment_type not null,
  courier_fee numeric(10,2) check (courier_fee is null or courier_fee >= 0),
  status public.order_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  delivered_at timestamptz
);

create table public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  changed_by uuid not null references public.profiles(id),
  old_status public.order_status,
  new_status public.order_status not null,
  note text,
  created_at timestamptz not null default now()
);

create index orders_business_created_idx on public.orders (business_id, created_at desc);
create index orders_courier_status_idx on public.orders (courier_id, status);
create index profiles_status_role_idx on public.profiles (status, role);

-- Güvenli yardımcı fonksiyon: rol ve onay kontrolü veritabanında yapılır.
create or replace function public.current_role()
returns public.account_role
language sql stable security definer
set search_path = ''
as $$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and p.status = 'approved'
$$;

create or replace function public.is_approved()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.status = 'approved'
  )
$$;

-- Auth kaydı sonrası başvuru profili açılır; kullanıcı admin rolü seçemez.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role public.account_role;
begin
  requested_role := (new.raw_user_meta_data ->> 'account_type')::public.account_role;
  if requested_role not in ('business', 'courier') then
    raise exception 'Geçersiz hesap türü';
  end if;

  insert into public.profiles (id, full_name, phone, role, status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.phone, new.raw_user_meta_data ->> 'phone', ''),
    requested_role,
    'pending'
  );

  if requested_role = 'business' then
    insert into public.businesses (profile_id, business_name, address)
    values (
      new.id,
      coalesce(new.raw_user_meta_data ->> 'business_name', 'İşletme başvurusu'),
      coalesce(new.raw_user_meta_data ->> 'business_address', 'Adres başvuruda tamamlanacak')
    );
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_motomax on auth.users;
create trigger on_auth_user_created_motomax
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.orders enable row level security;
alter table public.order_status_events enable row level security;

-- Kullanıcı yalnızca kendi profilini okuyabilir. Rol ve durum alanlarını değiştiremez.
create policy "profile_read_self_or_admin" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or public.current_role() = 'admin');

create policy "business_read_owner_or_admin" on public.businesses
for select to authenticated
using (
  profile_id = (select auth.uid())
  or public.current_role() = 'admin'
);

create policy "orders_read_by_participant" on public.orders
for select to authenticated
using (
  public.current_role() = 'admin'
  or (
    public.current_role() = 'business'
    and business_id in (select b.id from public.businesses b where b.profile_id = (select auth.uid()))
  )
  or (
    public.current_role() = 'courier'
    and courier_id = (select auth.uid())
  )
);

create policy "business_create_orders" on public.orders
for insert to authenticated
with check (
  public.current_role() = 'business'
  and business_id in (select b.id from public.businesses b where b.profile_id = (select auth.uid()))
  and courier_id is null
  and status = 'new'
);

create policy "order_events_read_participant" on public.order_status_events
for select to authenticated
using (
  public.current_role() = 'admin'
  or exists (
    select 1 from public.orders o
    where o.id = order_id
      and (
        o.courier_id = (select auth.uid())
        or o.business_id in (select b.id from public.businesses b where b.profile_id = (select auth.uid()))
      )
  )
);

-- Sipariş atama, onay/reddetme ve durum güncelleme yalnızca güvenilir sunucu
-- (Supabase Edge Function / service role) üzerinden yapılmalıdır.
-- service_role anahtarını asla mobil uygulamaya veya GitHub'a koymayın.
