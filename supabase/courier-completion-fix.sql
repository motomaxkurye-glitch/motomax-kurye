-- MotoMAX: Kurye teslimatını ödeme yöntemiyle güvenli biçimde tamamlama
-- Supabase Dashboard > SQL Editor içinde bu dosyanın tamamını çalıştırın.

-- Uygulamanın kullandığı sipariş alanları eski kurulumlarda eksik olabilir.
alter table public.orders
  add column if not exists payment_method text,
  add column if not exists order_price numeric(10,2);

-- Aynı siparişin iki kez teslim edilmesini engelleyen, kurye kimliğini
-- oturumdan alan güvenli RPC.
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
  v_order public.orders%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Oturum bulunamadı. Yeniden giriş yapın.';
  end if;

  if public.current_role() is distinct from 'courier'::public.account_role then
    raise exception 'Bu işlem yalnızca onaylı kuryeler tarafından yapılabilir.';
  end if;

  if p_payment_method not in ('cash', 'card') then
    raise exception 'Geçersiz ödeme yöntemi. Nakit veya kart seçin.';
  end if;

  select *
    into v_order
    from public.orders
   where id = p_order_id
   for update;

  if not found then
    raise exception 'Sipariş bulunamadı.';
  end if;

  if v_order.courier_id is distinct from auth.uid() then
    raise exception 'Bu sipariş size atanmadığı için teslim edilemez.';
  end if;

  if v_order.status <> 'picked_up'::public.order_status then
    raise exception 'Sipariş teslimata uygun durumda değil.';
  end if;

  update public.orders
     set status = 'delivered'::public.order_status,
         payment_method = p_payment_method,
         delivered_at = now(),
         updated_at = now()
   where id = p_order_id;

  insert into public.order_status_events
    (order_id, changed_by, old_status, new_status, note)
  values
    (p_order_id, auth.uid(), v_order.status,
     'delivered'::public.order_status,
     case when p_payment_method = 'cash' then 'Kurye tarafından nakit tahsil edildi'
          else 'Kurye tarafından kredi kartı ile ödeme alındı' end);
end;
$$;

revoke all on function public.courier_complete_order_with_payment(uuid, text) from public;
revoke all on function public.courier_complete_order_with_payment(uuid, text) from anon;
grant execute on function public.courier_complete_order_with_payment(uuid, text) to authenticated;
