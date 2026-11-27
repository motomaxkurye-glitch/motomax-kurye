-- MotoMAX: otomatik atama, kurye havuzu ve müsait kurye takibi
alter table public.orders add column if not exists pickup_latitude double precision;
alter table public.orders add column if not exists pickup_longitude double precision;

create table if not exists public.dispatch_settings(id integer primary key default 1 check(id=1),mode text not null default 'manual' check(mode in ('manual','auto','pool')),updated_at timestamptz not null default now());
insert into public.dispatch_settings(id,mode) values(1,'manual') on conflict(id) do nothing;
alter table public.dispatch_settings enable row level security;
drop policy if exists "admin_read_dispatch_settings" on public.dispatch_settings;
drop policy if exists "approved_users_read_dispatch_settings" on public.dispatch_settings;
create policy "approved_users_read_dispatch_settings" on public.dispatch_settings for select to authenticated using(public.current_role() in ('admin','business','courier'));
revoke all on public.dispatch_settings from anon,authenticated;
grant select on public.dispatch_settings to authenticated;

create table if not exists public.courier_presence(courier_id uuid primary key references public.profiles(id) on delete cascade,is_online boolean not null default false,latitude double precision,longitude double precision,battery_percent integer check(battery_percent is null or battery_percent between 0 and 100),updated_at timestamptz not null default now(),check((latitude is null or latitude between -90 and 90) and (longitude is null or longitude between -180 and 180)));
alter table public.courier_presence enable row level security;
drop policy if exists "admin_read_courier_presence" on public.courier_presence;
create policy "admin_read_courier_presence" on public.courier_presence for select to authenticated using(public.current_role()='admin');
revoke all on public.courier_presence from anon,authenticated;
grant select on public.courier_presence to authenticated;

create or replace function public.admin_set_dispatch_mode(p_mode text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_role()<>'admin' then raise exception 'Yönetici yetkisi gerekir'; end if;
 if p_mode not in ('manual','auto','pool') then raise exception 'Geçersiz dağıtım modu'; end if;
 insert into public.dispatch_settings(id,mode,updated_at) values(1,p_mode,now()) on conflict(id) do update set mode=excluded.mode,updated_at=now();
end; $$;
revoke all on function public.admin_set_dispatch_mode(text) from public;
grant execute on function public.admin_set_dispatch_mode(text) to authenticated;

create or replace function public.courier_update_presence(p_online boolean,p_latitude double precision default null,p_longitude double precision default null,p_battery_percent integer default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_role()<>'courier' then raise exception 'Onaylı kurye hesabı gerekir'; end if;
 if p_online and (p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180) then raise exception 'Çevrimiçi olmak için GPS konumu gerekir'; end if;
 insert into public.courier_presence(courier_id,is_online,latitude,longitude,battery_percent,updated_at) values(auth.uid(),p_online,p_latitude,p_longitude,p_battery_percent,now())
 on conflict(courier_id) do update set is_online=excluded.is_online,latitude=excluded.latitude,longitude=excluded.longitude,battery_percent=excluded.battery_percent,updated_at=now();
end; $$;
revoke all on function public.courier_update_presence(boolean,double precision,double precision,integer) from public;
grant execute on function public.courier_update_presence(boolean,double precision,double precision,integer) to authenticated;

create or replace function public.courier_list_pool_orders() returns table(id uuid,order_number bigint,pickup_address text,delivery_address text,customer_name text,package_description text,courier_fee numeric,created_at timestamptz) language plpgsql security definer set search_path='' as $$
begin
 if public.current_role()<>'courier' then raise exception 'Onaylı kurye hesabı gerekir'; end if;
 return query select o.id,o.order_number,o.pickup_address,o.delivery_address,o.customer_name,o.package_description,o.courier_fee,o.created_at from public.orders o where o.status='new' order by o.created_at asc limit 100;
end; $$;
revoke all on function public.courier_list_pool_orders() from public;
grant execute on function public.courier_list_pool_orders() to authenticated;

create or replace function public.courier_claim_pool_order(p_order_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_role()<>'courier' then raise exception 'Onaylı kurye hesabı gerekir'; end if;
 if not exists(select 1 from public.dispatch_settings where id=1 and mode='pool') then raise exception 'Sipariş havuzu şu anda kapalı'; end if;
 if not exists(select 1 from public.courier_presence where courier_id=auth.uid() and is_online=true and updated_at>now()-interval '2 minutes') then raise exception 'Sipariş almak için önce Müsaitim durumuna geçin'; end if;
 if exists(select 1 from public.orders where courier_id=auth.uid() and status in ('assigned','picked_up')) then raise exception 'Önce aktif teslimatınızı tamamlayın'; end if;
 perform 1 from public.orders where id=p_order_id and status='new' for update;
 if not found then raise exception 'Sipariş artık havuzda değil; listeyi yenileyin'; end if;
 update public.orders set courier_id=auth.uid(),status='assigned',updated_at=now() where id=p_order_id and status='new';
 if not found then raise exception 'Sipariş başka bir kurye tarafından alındı'; end if;
 insert into public.order_status_events(order_id,changed_by,old_status,new_status,note) values(p_order_id,auth.uid(),'new','assigned','Kurye havuzdan siparişi aldı');
end; $$;
revoke all on function public.courier_claim_pool_order(uuid) from public;
grant execute on function public.courier_claim_pool_order(uuid) to authenticated;

create or replace function public.auto_assign_new_order() returns trigger language plpgsql security definer set search_path='' as $$
declare v_mode text; v_courier uuid;
begin
 select mode into v_mode from public.dispatch_settings where id=1;
 if v_mode<>'auto' or new.pickup_latitude is null or new.pickup_longitude is null then return new; end if;
 select cp.courier_id into v_courier from public.courier_presence cp
 join public.profiles p on p.id=cp.courier_id and p.role='courier' and p.status='approved'
 where cp.is_online and cp.updated_at>now()-interval '2 minutes' and cp.latitude is not null and cp.longitude is not null
 and not exists(select 1 from public.orders a where a.courier_id=cp.courier_id and a.status in ('assigned','picked_up'))
 order by 6371*2*asin(sqrt(power(sin(radians(cp.latitude-new.pickup_latitude)/2),2)+cos(radians(new.pickup_latitude))*cos(radians(cp.latitude))*power(sin(radians(cp.longitude-new.pickup_longitude)/2),2)))
 for update of cp skip locked limit 1;
 if v_courier is not null then
  update public.orders set courier_id=v_courier,status='assigned',updated_at=now() where id=new.id;
  insert into public.order_status_events(order_id,changed_by,old_status,new_status,note) values(new.id,(select profile_id from public.businesses where id=new.business_id),'new','assigned','Alış adresine en yakın müsait kurye otomatik atandı');
 end if;
 return new;
end; $$;
drop trigger if exists orders_auto_assign_after_insert on public.orders;
create trigger orders_auto_assign_after_insert after insert on public.orders for each row execute function public.auto_assign_new_order();

do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='courier_presence') then alter publication supabase_realtime add table public.courier_presence; end if;
end $$;
