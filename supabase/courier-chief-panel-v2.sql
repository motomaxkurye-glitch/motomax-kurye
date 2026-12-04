-- MotoMAX: şef paneli paket, ekip ve teslimat işlemleri
-- Supabase SQL Editor'da bir kez çalıştırın. Yetkiler her RPC içinde doğrulanır.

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
    'dispatch_mode', coalesce((select ds.mode from public.dispatch_settings ds where ds.id = 1), 'manual'),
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
        'battery_percent', cp.battery_percent,
        'on_break', exists (
          select 1 from public.courier_break_requests br
          where br.courier_id = p.id and br.status = 'approved' and br.expires_at > now()
        ),
        'break_request', (
          select jsonb_build_object(
            'status', br.status,
            'duration_minutes', br.duration_minutes,
            'requested_at', br.requested_at,
            'expires_at', br.expires_at
          )
          from public.courier_break_requests br
          where br.courier_id = p.id
            and (br.status = 'pending' or (br.status = 'approved' and br.expires_at > now()))
          order by br.requested_at desc
          limit 1
        ),
        'latitude', case
          when cp.is_online = true and cp.admin_blocked = false
           and cp.updated_at > now() - interval '2 minutes'
           and not exists (
             select 1 from public.courier_break_requests br
             where br.courier_id = p.id and br.status = 'approved' and br.expires_at > now()
           )
          then cp.latitude else null end,
        'longitude', case
          when cp.is_online = true and cp.admin_blocked = false
           and cp.updated_at > now() - interval '2 minutes'
           and not exists (
             select 1 from public.courier_break_requests br
             where br.courier_id = p.id and br.status = 'approved' and br.expires_at > now()
           )
          then cp.longitude else null end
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
        'pickup_address', o.pickup_address,
        'delivery_address', o.delivery_address,
        'created_at', o.created_at
      ) order by o.created_at)
      from public.orders o
      left join public.profiles assigned on assigned.id = o.courier_id
      where o.status in ('new', 'assigned', 'picked_up')
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.courier_chief_return_order_to_pool(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_mode text;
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

  select ds.mode into v_mode
  from public.dispatch_settings ds
  where ds.id = 1;

  if v_mode is distinct from 'pool' then
    raise exception 'Havuza bırakmak için yönetici dağıtım modunu Havuz olarak ayarlamalı';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found or v_order.status <> 'assigned' or v_order.courier_id is null then
    raise exception 'Yalnızca henüz alınmamış, kuryeye atanmış paket havuza bırakılabilir';
  end if;

  update public.orders
  set courier_id = null,
      status = 'new',
      updated_at = now()
  where id = p_order_id;

  insert into public.order_status_events(order_id, changed_by, old_status, new_status, note)
  values (p_order_id, auth.uid(), 'assigned', 'new', 'Şef kurye paketi havuza bıraktı');
end;
$$;

create or replace function public.courier_complete_order_with_price(
  p_order_id uuid,
  p_order_price numeric,
  p_payment_method text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status public.order_status;
  v_old_price numeric;
begin
  if public.current_role() is distinct from 'courier'::public.account_role then
    raise exception 'Bu işlem için onaylı kurye hesabı gerekir';
  end if;

  if p_payment_method is null or p_payment_method not in ('cash', 'card', 'online') then
    raise exception 'Ödeme türünü nakit, kredi kartı veya online olarak seçin';
  end if;
  if p_order_price is null or p_order_price < 0 or p_order_price > 99999999.99 then
    raise exception 'Sipariş tutarı geçerli ve sıfırdan küçük olmamalı';
  end if;

  select status, order_price into v_old_status, v_old_price
  from public.orders
  where id = p_order_id and courier_id = auth.uid()
  for update;

  if not found then raise exception 'Bu sipariş size atanmamış'; end if;
  if v_old_status <> 'picked_up' then
    raise exception 'Yalnızca teslimata çıkmış sipariş tamamlanabilir';
  end if;

  update public.orders
  set order_price = p_order_price,
      payment_method = p_payment_method,
      payment_type = case when p_payment_method = 'cash'
        then 'cash_on_delivery'::public.payment_type
        else 'customer_pays'::public.payment_type end,
      status = 'delivered',
      delivered_at = now(),
      updated_at = now()
  where id = p_order_id;

  insert into public.order_status_events(order_id, changed_by, old_status, new_status, note)
  values (
    p_order_id,
    auth.uid(),
    v_old_status,
    'delivered',
    'Teslim edildi · tutar ' || coalesce(v_old_price, 0)::text || ' → ' || p_order_price::text || ' TL · ödeme ' || p_payment_method
  );
end;
$$;

revoke all on function public.courier_chief_operations() from public, anon;
revoke all on function public.courier_chief_return_order_to_pool(uuid) from public, anon;
revoke all on function public.courier_complete_order_with_price(uuid, numeric, text) from public, anon;
grant execute on function public.courier_chief_operations() to authenticated;
grant execute on function public.courier_chief_return_order_to_pool(uuid) to authenticated;
grant execute on function public.courier_complete_order_with_price(uuid, numeric, text) to authenticated;
