-- MotoMAX merkezi paket fiyatlandırması
-- Supabase SQL Editor'de bir kez çalıştırın.

alter table public.orders
  add column if not exists pickup_latitude double precision,
  add column if not exists pickup_longitude double precision,
  add column if not exists delivery_latitude double precision,
  add column if not exists delivery_longitude double precision,
  add column if not exists courier_fee numeric(10,2) check (courier_fee is null or courier_fee >= 0),
  add column if not exists business_fee numeric(10,2) check (business_fee is null or business_fee >= 0),
  add column if not exists courier_payout numeric(10,2) check (courier_payout is null or courier_payout >= 0),
  add column if not exists delivery_distance_km numeric(10,2) check (delivery_distance_km is null or delivery_distance_km >= 0);

create table if not exists public.motomax_pricing (
  id integer primary key default 1 check (id = 1),
  business_base_fee numeric(10,2) not null default 0 check (business_base_fee >= 0),
  courier_base_fee numeric(10,2) not null default 0 check (courier_base_fee >= 0),
  included_km numeric(8,2) not null default 0 check (included_km >= 0),
  business_included_km numeric(8,2) not null default 5 check (business_included_km >= 0),
  business_extra_km_fee numeric(10,2) not null default 15 check (business_extra_km_fee >= 0),
  courier_extra_km_fee numeric(10,2) not null default 0 check (courier_extra_km_fee >= 0),
  updated_at timestamptz not null default now()
);
alter table public.motomax_pricing add column if not exists business_included_km numeric(8,2) not null default 5 check (business_included_km >= 0);
insert into public.motomax_pricing(id) values (1) on conflict(id) do nothing;
update public.motomax_pricing set business_included_km=5 where id=1;

alter table public.motomax_pricing enable row level security;
drop policy if exists "admin_read_motomax_pricing" on public.motomax_pricing;
create policy "admin_read_motomax_pricing" on public.motomax_pricing
for select to authenticated using (public.current_role() = 'admin');
revoke all on public.motomax_pricing from anon, authenticated;
grant select on public.motomax_pricing to authenticated;

create or replace function public.admin_update_motomax_pricing(
  p_business_base_fee numeric,
  p_courier_base_fee numeric,
  p_included_km numeric,
  p_business_extra_km_fee numeric,
  p_courier_extra_km_fee numeric
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(public.current_role()::text,'') <> 'admin' then
    raise exception 'Bu işlem için yönetici yetkisi gerekir';
  end if;
  if p_business_base_fee is null or p_business_base_fee < 0
    or p_courier_base_fee is null or p_courier_base_fee < 0
    or p_included_km is null or p_included_km < 0
    or p_business_extra_km_fee is null or p_business_extra_km_fee < 0
    or p_courier_extra_km_fee is null or p_courier_extra_km_fee < 0 then
    raise exception 'Fiyatlar ve kilometre sınırı sıfır veya daha büyük olmalıdır';
  end if;
  insert into public.motomax_pricing(id,business_base_fee,courier_base_fee,included_km,business_extra_km_fee,courier_extra_km_fee,updated_at)
  values(1,p_business_base_fee,p_courier_base_fee,p_included_km,p_business_extra_km_fee,p_courier_extra_km_fee,now())
  on conflict(id) do update set
    business_base_fee=excluded.business_base_fee,
    courier_base_fee=excluded.courier_base_fee,
    included_km=excluded.included_km,
    business_extra_km_fee=excluded.business_extra_km_fee,
    courier_extra_km_fee=excluded.courier_extra_km_fee,
    updated_at=now();
end;
$$;
revoke all on function public.admin_update_motomax_pricing(numeric,numeric,numeric,numeric,numeric) from public;
grant execute on function public.admin_update_motomax_pricing(numeric,numeric,numeric,numeric,numeric) to authenticated;

create or replace function public.apply_motomax_order_pricing()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_cfg public.motomax_pricing%rowtype;
  v_km numeric(10,2) := 0;
  v_business_extra_km numeric(10,2) := 0;
  v_courier_extra_km numeric(10,2) := 0;
begin
  select * into v_cfg from public.motomax_pricing where id=1;
  if not found then return new; end if;

  if new.pickup_latitude is not null and new.pickup_longitude is not null
    and new.delivery_latitude is not null and new.delivery_longitude is not null then
    v_km := 6371 * 2 * asin(sqrt(
      power(sin(radians(new.delivery_latitude-new.pickup_latitude)/2),2)
      + cos(radians(new.pickup_latitude))*cos(radians(new.delivery_latitude))
      * power(sin(radians(new.delivery_longitude-new.pickup_longitude)/2),2)
    ));
  end if;
  v_km := round(v_km,2);
  v_business_extra_km := greatest(ceil(v_km-v_cfg.business_included_km),0);
  v_courier_extra_km := greatest(ceil(v_km-v_cfg.included_km),0);

  new.delivery_distance_km := v_km;
  new.business_fee := round(v_cfg.business_base_fee + v_business_extra_km*v_cfg.business_extra_km_fee,2);
  new.courier_payout := round(v_cfg.courier_base_fee + v_courier_extra_km*v_cfg.courier_extra_km_fee,2);
  new.courier_fee := new.courier_payout;
  return new;
end;
$$;

drop trigger if exists orders_apply_motomax_pricing on public.orders;
drop trigger if exists zz_orders_apply_motomax_pricing on public.orders;
create trigger zz_orders_apply_motomax_pricing
before insert or update of pickup_latitude,pickup_longitude,delivery_latitude,delivery_longitude
on public.orders
for each row execute function public.apply_motomax_order_pricing();
