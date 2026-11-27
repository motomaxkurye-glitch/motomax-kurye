-- MotoMAX güvenli işlemler: başvuru kararı, kurye atama ve teslimat durumu.
-- Supabase SQL Editor'da schema.sql dosyasından SONRA bir kez çalıştırın.

create or replace function public.admin_review_application(p_profile_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.account_status;
begin
  if public.current_role() <> 'admin' then
    raise exception 'Bu işlem için yönetici yetkisi gerekir';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Geçersiz başvuru kararı';
  end if;

  select status into v_status
  from public.profiles
  where id = p_profile_id
  for update;

  if not found or v_status <> 'pending' then
    raise exception 'Başvuru bulunamadı veya daha önce değerlendirilmiş';
  end if;

  update public.profiles
  set status = p_decision::public.account_status, updated_at = now()
  where id = p_profile_id;
end;
$$;

create or replace function public.admin_assign_courier(p_order_id uuid, p_courier_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.order_status;
begin
  if public.current_role() <> 'admin' then
    raise exception 'Bu işlem için yönetici yetkisi gerekir';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_courier_id and role = 'courier' and status = 'approved'
  ) then
    raise exception 'Onaylı kurye bulunamadı';
  end if;

  select status into v_status from public.orders
  where id = p_order_id for update;

  if not found or v_status <> 'new' then
    raise exception 'Sipariş bulunamadı veya zaten atanmış';
  end if;

  update public.orders
  set courier_id = p_courier_id, status = 'assigned', updated_at = now()
  where id = p_order_id;

  insert into public.order_status_events(order_id, changed_by, old_status, new_status, note)
  values (p_order_id, auth.uid(), 'new', 'assigned', 'Yönetici kurye atadı');
end;
$$;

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
end;
$$;

revoke all on function public.admin_review_application(uuid, text) from public;
revoke all on function public.admin_assign_courier(uuid, uuid) from public;
revoke all on function public.courier_update_order_status(uuid, text) from public;
grant execute on function public.admin_review_application(uuid, text) to authenticated;
grant execute on function public.admin_assign_courier(uuid, uuid) to authenticated;
grant execute on function public.courier_update_order_status(uuid, text) to authenticated;
