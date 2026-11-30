-- MotoMAX: Kurye teslimatı sırasında ödeme türünü güvenli biçimde kaydet
-- Supabase SQL Editor içinde bir kez çalıştırın.
create or replace function public.courier_complete_order_with_payment(
  p_order_id uuid,
  p_payment_method text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status public.order_status;
begin
  if public.current_role() <> 'courier' then
    raise exception 'Bu işlem için onaylı kurye hesabı gerekir';
  end if;
  if p_payment_method not in ('cash', 'card') then
    raise exception 'Ödeme türü nakit veya kredi kartı olmalıdır';
  end if;
  select status into v_old_status
  from public.orders
  where id = p_order_id and courier_id = auth.uid()
  for update;
  if not found then raise exception 'Bu sipariş size atanmamış'; end if;
  if v_old_status <> 'picked_up' then
    raise exception 'Yalnızca teslimata çıkmış sipariş tamamlanabilir';
  end if;
  update public.orders
  set payment_method = p_payment_method, status = 'delivered',
      delivered_at = now(), updated_at = now()
  where id = p_order_id;
  insert into public.order_status_events(order_id, changed_by, old_status, new_status, note)
  values (p_order_id, auth.uid(), v_old_status, 'delivered',
          case when p_payment_method = 'cash' then 'Teslim edildi · Nakit' else 'Teslim edildi · Kredi kartı' end);
end;
$$;
revoke all on function public.courier_complete_order_with_payment(uuid, text) from public;
grant execute on function public.courier_complete_order_with_payment(uuid, text) to authenticated;
