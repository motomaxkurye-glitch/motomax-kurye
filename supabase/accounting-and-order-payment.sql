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

create table if not exists public.business_expenses(id uuid primary key default gen_random_uuid(),category text not null,description text not null,amount numeric(10,2) not null check(amount>0),expense_date timestamptz not null default now(),created_by uuid not null references public.profiles(id));
alter table public.business_expenses enable row level security;
drop policy if exists "admin_read_business_expenses" on public.business_expenses;
create policy "admin_read_business_expenses" on public.business_expenses for select to authenticated using(public.current_role()='admin');
revoke all on public.business_expenses from anon,authenticated;
grant select on public.business_expenses to authenticated;
create or replace function public.admin_add_expense(p_category text,p_description text,p_amount numeric)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_role()<>'admin' then raise exception 'Yönetici yetkisi gerekir'; end if;
 if coalesce(trim(p_category),'')='' or coalesce(trim(p_description),'')='' or p_amount is null or p_amount<=0 then raise exception 'Gider bilgilerini kontrol edin'; end if;
 insert into public.business_expenses(category,description,amount,created_by) values(trim(p_category),trim(p_description),p_amount,auth.uid());
end; $$;
revoke all on function public.admin_add_expense(text,text,numeric) from public;
grant execute on function public.admin_add_expense(text,text,numeric) to authenticated;
