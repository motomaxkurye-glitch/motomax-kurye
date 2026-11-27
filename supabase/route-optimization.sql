-- MotoMAX: çoklu paket ve otomatik teslimat rotası
-- Bu dosyayı Supabase SQL Editor'de bir kez çalıştırın.

alter table public.orders
  add column if not exists delivery_latitude double precision,
  add column if not exists delivery_longitude double precision;

alter table public.orders
  drop constraint if exists orders_delivery_coordinates_check;
alter table public.orders
  add constraint orders_delivery_coordinates_check
  check (
    (delivery_latitude is null or delivery_latitude between -90 and 90)
    and (delivery_longitude is null or delivery_longitude between -180 and 180)
  );

-- Kurye artık birden fazla aktif sipariş taşıyabilir.
create or replace function public.courier_claim_pool_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
begin
  if public.current_role()<>'courier' then
    raise exception 'Onaylı kurye hesabı gerekir';
  end if;
  if not exists(select 1 from public.dispatch_settings where id=1 and mode='pool') then
    raise exception 'Sipariş havuzu şu anda kapalı';
  end if;
  if not exists(
    select 1 from public.courier_presence
    where courier_id=auth.uid() and is_online=true
      and updated_at>now()-interval '2 minutes'
  ) then
    raise exception 'Sipariş almak için önce Müsaitim durumuna geçin';
  end if;

  -- Satır kilidi aynı siparişin iki kurye tarafından alınmasını önler.
  perform 1 from public.orders
    where id=p_order_id and status='new'
    for update;
  if not found then
    raise exception 'Sipariş artık havuzda değil; listeyi yenileyin';
  end if;

  update public.orders
    set courier_id=auth.uid(),status='assigned',updated_at=now()
    where id=p_order_id and status='new';
  if not found then
    raise exception 'Sipariş başka bir kurye tarafından alındı';
  end if;

  insert into public.order_status_events(order_id,changed_by,old_status,new_status,note)
  values(p_order_id,auth.uid(),'new','assigned','Kurye havuzdan siparişi aldı');
end;
$$;
revoke all on function public.courier_claim_pool_order(uuid) from public;
grant execute on function public.courier_claim_pool_order(uuid) to authenticated;

-- Otomatik atama da üzerinde aktif paket bulunan kuryelere yeni paket verebilir.
create or replace function public.auto_assign_new_order()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare
  v_mode text;
  v_courier uuid;
begin
  select mode into v_mode from public.dispatch_settings where id=1;
  if v_mode<>'auto' or new.pickup_latitude is null or new.pickup_longitude is null then
    return new;
  end if;

  select cp.courier_id into v_courier
  from public.courier_presence cp
  join public.profiles p
    on p.id=cp.courier_id and p.role='courier' and p.status='approved'
  where cp.is_online
    and cp.updated_at>now()-interval '2 minutes'
    and cp.latitude is not null and cp.longitude is not null
  order by
    6371*2*asin(sqrt(
      power(sin(radians(cp.latitude-new.pickup_latitude)/2),2)
      +cos(radians(new.pickup_latitude))*cos(radians(cp.latitude))
      *power(sin(radians(cp.longitude-new.pickup_longitude)/2),2)
    ))
  for update of cp skip locked
  limit 1;

  if v_courier is not null then
    update public.orders
      set courier_id=v_courier,status='assigned',updated_at=now()
      where id=new.id;
    insert into public.order_status_events(order_id,changed_by,old_status,new_status,note)
    values(
      new.id,
      (select profile_id from public.businesses where id=new.business_id),
      'new','assigned',
      'Alış adresine en yakın müsait kurye otomatik atandı'
    );
  end if;
  return new;
end;
$$;

-- Teslimat koordinatları işletme sipariş formundan gelir.
-- Koordinatı bulunamayan siparişler normal şekilde çalışır; rota haritasında uyarı gösterilir.
