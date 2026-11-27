-- MotoMAX canlı kurye takibi
-- Supabase SQL Editor'da bu dosyanın tamamını bir kez çalıştırın.
-- Konum sadece kurye siparişi teslim aldı (picked_up) durumundayken yazılır.
-- İşletme yalnızca kendi aktif teslimatındaki kuryenin konumunu okuyabilir.

create table if not exists public.courier_locations (
  courier_id uuid primary key references public.profiles(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m double precision,
  updated_at timestamptz not null default now()
);

create index if not exists courier_locations_order_idx
  on public.courier_locations(order_id);

alter table public.courier_locations enable row level security;

drop policy if exists "business_read_active_courier_locations" on public.courier_locations;
create policy "business_read_active_courier_locations"
on public.courier_locations
for select to authenticated
using (
  public.current_role() = 'admin'
  or exists (
    select 1
    from public.orders o
    join public.businesses b on b.id = o.business_id
    where o.id = courier_locations.order_id
      and o.courier_id = courier_locations.courier_id
      and o.status = 'picked_up'
      and b.profile_id = (select auth.uid())
  )
);

revoke all on table public.courier_locations from anon, authenticated;
grant select on table public.courier_locations to authenticated;

create or replace function public.courier_update_location(
  p_order_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_m double precision default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_role() <> 'courier' then
    raise exception 'Bu işlem için onaylı kurye hesabı gerekir';
  end if;
  if p_latitude is null or p_latitude not between -90 and 90
     or p_longitude is null or p_longitude not between -180 and 180 then
    raise exception 'Geçersiz konum bilgisi';
  end if;
  if not exists (
    select 1 from public.orders
    where id = p_order_id
      and courier_id = auth.uid()
      and status = 'picked_up'
  ) then
    raise exception 'Yalnızca teslim aldığınız aktif sipariş için konum paylaşabilirsiniz';
  end if;

  insert into public.courier_locations(
    courier_id, order_id, latitude, longitude, accuracy_m, updated_at
  )
  values (auth.uid(), p_order_id, p_latitude, p_longitude, p_accuracy_m, now())
  on conflict (courier_id) do update
    set order_id = excluded.order_id,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        accuracy_m = excluded.accuracy_m,
        updated_at = now();
end;
$$;

revoke all on function public.courier_update_location(uuid, double precision, double precision, double precision) from public;
grant execute on function public.courier_update_location(uuid, double precision, double precision, double precision) to authenticated;

-- Teslimat tamamlandığında son konumu sil; takip otomatik olarak sona ersin.
create or replace function public.courier_update_order_status(p_order_id uuid, p_new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status public.order_status;
  v_next_status public.order_status;
begin
  if public.current_role() <> 'courier' then
    raise exception 'Bu işlem için onaylı kurye hesabı gerekir';
  end if;
  if p_new_status not in ('picked_up', 'delivered') then
    raise exception 'Geçersiz teslimat durumu';
  end if;
  v_next_status := p_new_status::public.order_status;

  select status into v_old_status
  from public.orders
  where id = p_order_id and courier_id = auth.uid()
  for update;

  if not found then
    raise exception 'Bu sipariş size atanmamış';
  end if;
  if not (
    (v_old_status = 'assigned' and v_next_status = 'picked_up')
    or (v_old_status = 'picked_up' and v_next_status = 'delivered')
  ) then
    raise exception 'Bu sipariş için geçersiz durum geçişi';
  end if;

  update public.orders
  set status = v_next_status,
      delivered_at = case when v_next_status = 'delivered' then now() else delivered_at end,
      updated_at = now()
  where id = p_order_id;

  insert into public.order_status_events(order_id, changed_by, old_status, new_status)
  values (p_order_id, auth.uid(), v_old_status, v_next_status);

  if v_next_status = 'delivered' then
    delete from public.courier_locations
    where courier_id = auth.uid() and order_id = p_order_id;
  end if;
end;
$$;

revoke all on function public.courier_update_order_status(uuid, text) from public;
grant execute on function public.courier_update_order_status(uuid, text) to authenticated;

-- Supabase Realtime yayınına tabloyu güvenli biçimde ekle.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'courier_locations'
  ) then
    alter publication supabase_realtime add table public.courier_locations;
  end if;
end;
$$;
