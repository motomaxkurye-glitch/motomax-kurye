-- MotoMAX işletme sipariş düzenleme ve iptal RPC'leri
-- Supabase SQL Editor'da bir kez çalıştırın.
create or replace function public.business_cancel_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_business_id uuid;
begin
  if coalesce(public.current_role()::text,'') <> 'business' then
    raise exception 'Bu işlem için işletme yetkisi gerekir';
  end if;
  select b.id into v_business_id
  from public.businesses b
  where b.profile_id = auth.uid();
  if v_business_id is null then raise exception 'İşletme hesabı bulunamadı'; end if;
  update public.orders
     set status = 'cancelled'
   where id = p_order_id
     and business_id = v_business_id
     and status = 'new'
     and courier_id is null;
  if not found then
    raise exception 'Yalnızca henüz kuryeye atanmamış yeni siparişler iptal edilebilir';
  end if;
end;
$$;

create or replace function public.business_update_order(
  p_order_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_package_description text,
  p_order_price numeric,
  p_payment_method text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_business_id uuid;
begin
  if coalesce(public.current_role()::text,'') <> 'business' then
    raise exception 'Bu işlem için işletme yetkisi gerekir';
  end if;
  select b.id into v_business_id
  from public.businesses b
  where b.profile_id = auth.uid();
  if v_business_id is null then raise exception 'İşletme hesabı bulunamadı'; end if;
  if nullif(trim(p_customer_name),'') is null
     or nullif(trim(p_customer_phone),'') is null
     or nullif(trim(p_delivery_address),'') is null
     or p_order_price is null or p_order_price < 0
     or p_payment_method not in ('online','card','cash') then
    raise exception 'Sipariş bilgilerini kontrol edin';
  end if;
  update public.orders
     set customer_name = trim(p_customer_name),
         customer_phone = trim(p_customer_phone),
         delivery_address = trim(p_delivery_address),
         package_description = nullif(trim(coalesce(p_package_description,'')),''),
         order_price = p_order_price,
         payment_method = p_payment_method,
         payment_type = case when p_payment_method = 'cash' then 'cash_on_delivery' else 'customer_pays' end
   where id = p_order_id
     and business_id = v_business_id
     and status = 'new'
     and courier_id is null;
  if not found then
    raise exception 'Yalnızca henüz kuryeye atanmamış yeni siparişler düzenlenebilir';
  end if;
end;
$$;

revoke all on function public.business_cancel_order(uuid) from public;
revoke all on function public.business_update_order(uuid,text,text,text,text,numeric,text) from public;
grant execute on function public.business_cancel_order(uuid) to authenticated;
grant execute on function public.business_update_order(uuid,text,text,text,text,numeric,text) to authenticated;
