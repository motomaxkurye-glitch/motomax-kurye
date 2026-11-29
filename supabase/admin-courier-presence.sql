-- MotoMAX: yönetici kurye çevrimiçi durum kontrolü.
-- Supabase SQL Editor'da bir kez çalıştırın.

alter table public.courier_presence
  add column if not exists admin_blocked boolean not null default false;

drop policy if exists "courier_read_own_presence" on public.courier_presence;
create policy "courier_read_own_presence" on public.courier_presence
for select to authenticated using (courier_id=auth.uid() and public.current_role()='courier');

-- Yöneticiler tüm kurye durumlarını listeleyebilir.
drop policy if exists "admin_read_courier_presence" on public.courier_presence;
create policy "admin_read_courier_presence" on public.courier_presence
for select to authenticated using (public.current_role()='admin');

grant select on public.courier_presence to authenticated;

create or replace function public.courier_update_presence(
  p_online boolean,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_battery_percent integer default null
) returns void
language plpgsql
security definer
set search_path=''
as $$
begin
  if public.current_role()<>'courier' then
    raise exception 'Onaylı kurye hesabı gerekir';
  end if;
  if p_online is not true then
    raise exception 'Çevrimdışı duruma yalnızca yönetici alabilir';
  end if;
  if exists(select 1 from public.courier_presence where courier_id=auth.uid() and admin_blocked=true) then
    raise exception 'Yönetici çevrimiçi olmanı kapattı. Yöneticiyle iletişime geç.';
  end if;
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90
     or p_longitude not between -180 and 180 then
    raise exception 'Çevrimiçi olmak için geçerli GPS konumu gerekir';
  end if;
  insert into public.courier_presence(courier_id,is_online,latitude,longitude,battery_percent,updated_at,admin_blocked)
  values(auth.uid(),true,p_latitude,p_longitude,p_battery_percent,now(),false)
  on conflict(courier_id) do update
  set is_online=true,latitude=excluded.latitude,longitude=excluded.longitude,
      battery_percent=excluded.battery_percent,updated_at=now()
  where public.courier_presence.admin_blocked=false;
  if not found then
    raise exception 'Yönetici çevrimiçi olmanı kapattı. Yöneticiyle iletişime geç.';
  end if;
end;
$$;
revoke all on function public.courier_update_presence(boolean,double precision,double precision,integer) from public;
grant execute on function public.courier_update_presence(boolean,double precision,double precision,integer) to authenticated;

create or replace function public.admin_set_courier_presence(p_courier_id uuid,p_online boolean)
returns void
language plpgsql
security definer
set search_path=''
as $$
begin
  if public.current_role()<>'admin' then
    raise exception 'Bu işlem için yönetici yetkisi gerekir';
  end if;
  if not exists(select 1 from public.profiles where id=p_courier_id and role='courier' and status='approved') then
    raise exception 'Onaylı kurye bulunamadı';
  end if;
  if p_online then
    -- Yönetici kuryeyi doğrudan çevrimiçi yapabilir.
    insert into public.courier_presence(courier_id,is_online,updated_at,admin_blocked)
    values(p_courier_id,true,now(),false)
    on conflict(courier_id) do update
    set is_online=true,admin_blocked=false,updated_at=now();
  else
    insert into public.courier_presence(courier_id,is_online,updated_at,admin_blocked)
    values(p_courier_id,false,now(),true)
    on conflict(courier_id) do update
    set is_online=false,admin_blocked=true,updated_at=now();
  end if;
end;
$$;
revoke all on function public.admin_set_courier_presence(uuid,boolean) from public;
grant execute on function public.admin_set_courier_presence(uuid,boolean) to authenticated;
