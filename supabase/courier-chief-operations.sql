-- MotoMAX: şef kuryeye sınırlı operasyon yetkileri
-- Supabase SQL Editor'da çalıştırın. Yetkiler sunucu tarafında şeflik işaretiyle doğrulanır.

alter table public.profiles
  add column if not exists is_courier_chief boolean not null default false;

create or replace function public.courier_chief_operations()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if public.current_role() is distinct from 'courier'::public.account_role
     or not exists (
       select 1 from public.profiles p
       where p.id = auth.uid()
         and p.role = 'courier'
         and p.status = 'approved'
         and p.is_courier_chief = true
     ) then
    raise exception 'Bu bölüm yalnızca onaylı şef kuryelere açıktır';
  end if;

  select jsonb_build_object(
    'couriers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.full_name,
        'is_online', coalesce(cp.is_online = true and cp.admin_blocked = false and cp.updated_at > now() - interval '2 minutes', false),
        'active_orders', (
          select count(*) from public.orders a
          where a.courier_id = p.id and a.status in ('assigned', 'picked_up')
        ),
        'last_seen', cp.updated_at,
        'on_break', exists (select 1 from public.courier_break_requests br where br.courier_id = p.id and br.status = 'approved' and br.expires_at > now()),
        'latitude', case when cp.is_online = true and cp.admin_blocked = false and cp.updated_at > now() - interval '2 minutes' and not exists (select 1 from public.courier_break_requests br where br.courier_id = p.id and br.status = 'approved' and br.expires_at > now()) then cp.latitude else null end,
        'longitude', case when cp.is_online = true and cp.admin_blocked = false and cp.updated_at > now() - interval '2 minutes' and not exists (select 1 from public.courier_break_requests br where br.courier_id = p.id and br.status = 'approved' and br.expires_at > now()) then cp.longitude else null end
      ) order by p.full_name)
      from public.profiles p
      left join public.courier_presence cp on cp.courier_id = p.id
      where p.role = 'courier' and p.status = 'approved'
    ), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'order_number', o.order_number,
        'status', o.status,
        'courier_id', o.courier_id,
        'courier_name', assigned.full_name,
        'created_at', o.created_at
      ) order by o.created_at)
      from public.orders o
      left join public.profiles assigned on assigned.id = o.courier_id
      where o.status in ('new', 'assigned')
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.courier_chief_assign_order(
  p_order_id uuid,
  p_courier_id uuid
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_courier_name text;
begin
  if public.current_role() is distinct from 'courier'::public.account_role
     or not exists (
       select 1 from public.profiles p
       where p.id = auth.uid()
         and p.role = 'courier'
         and p.status = 'approved'
         and p.is_courier_chief = true
     ) then
    raise exception 'Bu işlem yalnızca onaylı şef kuryelere açıktır';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found or v_order.status not in ('new', 'assigned') then
    raise exception 'Yalnızca yeni veya henüz alınmamış siparişler atanabilir';
  end if;

  select p.full_name into v_courier_name
  from public.profiles p
  join public.courier_presence cp on cp.courier_id = p.id
  where p.id = p_courier_id
    and p.role = 'courier'
    and p.status = 'approved'
    and cp.is_online = true
    and cp.admin_blocked = false
    and cp.updated_at > now() - interval '2 minutes'
    and not exists (
      select 1 from public.courier_break_requests br
      where br.courier_id = p.id
        and br.status = 'approved'
        and br.expires_at > now()
    );

  if v_courier_name is null then
    raise exception 'Seçilen kurye çevrimiçi, güncel ve molada değil olmalıdır';
  end if;

  if v_order.courier_id = p_courier_id then
    raise exception 'Sipariş zaten bu kuryeye atanmış';
  end if;

  update public.orders
  set courier_id = p_courier_id,
      status = 'assigned',
      updated_at = now()
  where id = p_order_id;

  insert into public.order_status_events(order_id, changed_by, old_status, new_status, note)
  values (
    p_order_id,
    auth.uid(),
    v_order.status,
    'assigned',
    'Şef kurye tarafından ' || v_courier_name || ' adlı kuryeye atandı'
  );
end;
$$;

revoke all on function public.courier_chief_operations() from public, anon;
revoke all on function public.courier_chief_assign_order(uuid, uuid) from public, anon;
grant execute on function public.courier_chief_operations() to authenticated;
grant execute on function public.courier_chief_assign_order(uuid, uuid) to authenticated;
