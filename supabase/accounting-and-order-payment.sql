-- MotoMAX muhasebe ve işletme sipariş formu güncellemesi
alter table public.orders add column if not exists order_price numeric(10,2) check(order_price is null or order_price>=0);
alter table public.orders add column if not exists payment_method text check(payment_method is null or payment_method in ('online','card','cash'));
alter table public.orders add column if not exists business_fee numeric(10,2) check(business_fee is null or business_fee>=0);
alter table public.orders add column if not exists courier_payout numeric(10,2) check(courier_payout is null or courier_payout>=0);

-- İşletme sipariş açarken muhasebe tutarlarını belirleyemez.
create or replace function public.clear_business_finance_on_order_insert()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if public.current_role()='business' then
  new.business_fee:=null;
  new.courier_payout:=null;
  new.courier_fee:=null;
 end if;
 return new;
end; $$;
drop trigger if exists orders_clear_business_finance on public.orders;
create trigger orders_clear_business_finance before insert on public.orders for each row execute function public.clear_business_finance_on_order_insert();

create or replace function public.admin_set_order_finance(p_order_id uuid,p_business_fee numeric,p_courier_payout numeric)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_role()<>'admin' then raise exception 'Yönetici yetkisi gerekir'; end if;
 if p_business_fee is null or p_courier_payout is null or p_business_fee<0 or p_courier_payout<0 then raise exception 'Ücretler sıfır veya daha büyük olmalıdır'; end if;
 update public.orders set business_fee=p_business_fee,courier_payout=p_courier_payout,updated_at=now() where id=p_order_id;
 if not found then raise exception 'Sipariş bulunamadı'; end if;
end; $$;
revoke all on function public.admin_set_order_finance(uuid,numeric,numeric) from public;
grant execute on function public.admin_set_order_finance(uuid,numeric,numeric) to authenticated;
