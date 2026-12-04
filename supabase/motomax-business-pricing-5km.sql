-- İşletme paketlerinde ilk 5 km sabit ücret; aşan her başlayan kilometre ek ücret.
-- Kurye hakedişindeki dahil kilometre ayarı aynen korunur.

alter table public.motomax_pricing
  add column if not exists business_included_km numeric(8,2) not null default 5
  check (business_included_km >= 0);

update public.motomax_pricing
set business_included_km = 5,
    business_extra_km_fee = 15,
    updated_at = now()
where id = 1;

create or replace function public.apply_motomax_order_pricing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.motomax_pricing%rowtype;
  v_km numeric(10,2) := 0;
  v_business_extra_km numeric(10,2) := 0;
  v_courier_extra_km numeric(10,2) := 0;
begin
  select * into v_cfg from public.motomax_pricing where id = 1;
  if not found then return new; end if;

  if new.pickup_latitude is not null and new.pickup_longitude is not null
     and new.delivery_latitude is not null and new.delivery_longitude is not null then
    v_km := 6371 * 2 * asin(sqrt(
      power(sin(radians(new.delivery_latitude-new.pickup_latitude)/2), 2)
      + cos(radians(new.pickup_latitude))*cos(radians(new.delivery_latitude))
      * power(sin(radians(new.delivery_longitude-new.pickup_longitude)/2), 2)
    ));
  end if;

  v_km := round(v_km, 2);
  v_business_extra_km := greatest(ceil(v_km - v_cfg.business_included_km), 0);
  v_courier_extra_km := greatest(ceil(v_km - v_cfg.included_km), 0);

  new.delivery_distance_km := v_km;
  new.business_fee := round(v_cfg.business_base_fee + v_business_extra_km * v_cfg.business_extra_km_fee, 2);
  new.courier_payout := round(v_cfg.courier_base_fee + v_courier_extra_km * v_cfg.courier_extra_km_fee, 2);
  new.courier_fee := new.courier_payout;
  return new;
end;
$$;
