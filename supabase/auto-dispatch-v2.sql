-- MotoMAX otomatik kurye atama v2
-- Supabase SQL Editor'de bir kez çalıştırın.
-- Yeni sipariş, kurye çevrimiçi olduğunda veya mod otomatiğe alındığında
-- bekleyen siparişleri en yakın uygun kuryeye dağıtır.

alter table public.courier_presence
  add column if not exists admin_blocked boolean not null default false;

create table if not exists public.courier_break_requests (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references public.profiles(id) on delete cascade,
  duration_minutes integer not null check (duration_minutes in (5,15,45)),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  expires_at timestamptz
);
alter table public.courier_break_requests enable row level security;
drop policy if exists courier_break_read_own on public.courier_break_requests;
create policy courier_break_read_own on public.courier_break_requests
for select to authenticated using (courier_id=auth.uid() and public.current_role()='courier');
drop policy if exists courier_break_admin_read on public.courier_break_requests;
create policy courier_break_admin_read on public.courier_break_requests
for select to authenticated using (public.current_role()='admin');
grant select on public.courier_break_requests to authenticated;

create or replace function public.motomax_run_auto_dispatch()
returns integer
language plpgsql
security definer
set search_path=''
as $$
declare
  v_order record;
  v_courier uuid;
  v_changed_by uuid;
  v_assigned integer := 0;
begin
  if not exists(select 1 from public.dispatch_settings where id=1 and mode='auto') then
    return 0;
  end if;

  for v_order in
    select o.id,o.business_id,o.order_number,o.pickup_latitude,o.pickup_longitude
    from public.orders o
    where o.status='new'
      and o.courier_id is null
      and o.pickup_latitude is not null
      and o.pickup_longitude is not null
    order by o.created_at asc
    limit 50
    for update of o skip locked
  loop
    v_courier := null;

    select cp.courier_id into v_courier
    from public.courier_presence cp
    join public.profiles p
      on p.id=cp.courier_id
     and p.role='courier'
     and p.status='approved'
    where cp.is_online=true
      and coalesce(cp.admin_blocked,false)=false
      and cp.updated_at > now()-interval '2 minutes'
      and cp.latitude is not null
      and cp.longitude is not null
      and not exists (
        select 1 from public.orders active_order
        where active_order.courier_id=cp.courier_id
          and active_order.status in ('assigned','picked_up')
      )
      and not exists (
        select 1 from public.courier_break_requests br
        where br.courier_id=cp.courier_id
          and br.status='approved'
          and br.expires_at > now()
      )
    order by
      6371 * 2 * asin(sqrt(
        power(sin(radians(cp.latitude-v_order.pickup_latitude)/2),2)
        + cos(radians(v_order.pickup_latitude))*cos(radians(cp.latitude))
        * power(sin(radians(cp.longitude-v_order.pickup_longitude)/2),2)
      )) asc,
      cp.updated_at desc
    limit 1
    for update of cp skip locked;

    if v_courier is not null then
      update public.orders
      set courier_id=v_courier,status='assigned',updated_at=now()
      where id=v_order.id and status='new' and courier_id is null;

      if found then
        select b.profile_id into v_changed_by
        from public.businesses b where b.id=v_order.business_id;

        if v_changed_by is not null then
          insert into public.order_status_events(order_id,changed_by,old_status,new_status,note)
          values(v_order.id,v_changed_by,'new','assigned',
            'Otomatik atama: alış adresine en yakın müsait kurye seçildi');
        end if;
        v_assigned := v_assigned+1;
      end if;
    end if;
  end loop;

  return v_assigned;
end;
$$;

revoke all on function public.motomax_run_auto_dispatch() from public,anon,authenticated;

create or replace function public.motomax_auto_dispatch_trigger()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  perform public.motomax_run_auto_dispatch();
  return null;
end;
$$;
revoke all on function public.motomax_auto_dispatch_trigger() from public,anon,authenticated;

drop trigger if exists orders_auto_assign_after_insert on public.orders;
create trigger orders_auto_assign_after_insert
after insert on public.orders
for each row execute function public.motomax_auto_dispatch_trigger();

drop trigger if exists courier_presence_auto_dispatch on public.courier_presence;
create trigger courier_presence_auto_dispatch
after insert or update of is_online,latitude,longitude on public.courier_presence
for each row when (new.is_online=true)
execute function public.motomax_auto_dispatch_trigger();

drop trigger if exists dispatch_settings_auto_dispatch on public.dispatch_settings;
create trigger dispatch_settings_auto_dispatch
after insert or update of mode on public.dispatch_settings
for each row when (new.mode='auto')
execute function public.motomax_auto_dispatch_trigger();

create or replace function public.admin_retry_auto_dispatch()
returns integer
language plpgsql
security definer
set search_path=''
as $$
declare v_count integer;
begin
  if coalesce(public.current_role()::text,'') <> 'admin' then
    raise exception 'Bu işlem için yönetici yetkisi gerekir';
  end if;
  v_count := public.motomax_run_auto_dispatch();
  return v_count;
end;
$$;
revoke all on function public.admin_retry_auto_dispatch() from public,anon;
grant execute on function public.admin_retry_auto_dispatch() to authenticated;

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='courier_presence') then
    alter publication supabase_realtime add table public.courier_presence;
  end if;
end $$;
