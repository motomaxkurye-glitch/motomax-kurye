-- MotoMAX işletme cari hesapları
-- Önce supabase/motomax-pricing.sql ve muhasebe kolonları kurulu olmalıdır.

create table if not exists public.business_account_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  order_id uuid references public.orders(id) on delete set null,
  entry_type text not null check (entry_type in ('charge','payment')),
  description text not null,
  amount numeric(10,2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create unique index if not exists business_account_one_charge_per_order
  on public.business_account_transactions(order_id)
  where order_id is not null and entry_type='charge';
create index if not exists business_account_business_date_idx
  on public.business_account_transactions(business_id, occurred_at desc);

alter table public.business_account_transactions enable row level security;
drop policy if exists "admin_read_business_account_transactions" on public.business_account_transactions;
create policy "admin_read_business_account_transactions"
  on public.business_account_transactions
  for select to authenticated
  using (public.current_role() = 'admin');
revoke all on public.business_account_transactions from anon, authenticated;
grant select on public.business_account_transactions to authenticated;

create or replace function public.record_business_order_charge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'delivered' and new.business_fee is not null and new.business_fee > 0 then
    insert into public.business_account_transactions
      (business_id, order_id, entry_type, description, amount, occurred_at)
    values
      (new.business_id, new.id, 'charge',
       'Teslim edilen paket #' || new.order_number::text,
       new.business_fee, coalesce(new.delivered_at, new.updated_at, now()))
    on conflict (order_id) where order_id is not null and entry_type='charge' do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_record_business_charge on public.orders;
create trigger orders_record_business_charge
after insert or update of status, business_fee on public.orders
for each row execute function public.record_business_order_charge();

-- Önceden teslim edilmiş ve işletme ücreti kayıtlı siparişleri cari hesaba aktar.
insert into public.business_account_transactions
  (business_id, order_id, entry_type, description, amount, occurred_at)
select o.business_id, o.id, 'charge',
       'Teslim edilen paket #' || o.order_number::text,
       o.business_fee, coalesce(o.delivered_at, o.updated_at, o.created_at)
from public.orders o
where o.status='delivered'
  and o.business_fee is not null
  and o.business_fee > 0
on conflict (order_id) where order_id is not null and entry_type='charge' do nothing;

create or replace function public.admin_record_business_payment(
  p_business_id uuid,
  p_amount numeric,
  p_note text,
  p_paid_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if coalesce(public.current_role()::text,'') <> 'admin' then
    raise exception 'Bu işlem için yönetici yetkisi gerekir';
  end if;
  if p_business_id is null or p_amount is null or p_amount <= 0 then
    raise exception 'İşletme ve geçerli tahsilat tutarı girilmelidir';
  end if;
  if not exists (select 1 from public.businesses b where b.id=p_business_id) then
    raise exception 'İşletme bulunamadı';
  end if;

  insert into public.business_account_transactions
    (business_id, entry_type, description, amount, occurred_at, created_by)
  values
    (p_business_id, 'payment',
     coalesce(nullif(trim(p_note),''),'İşletme tahsilatı'),
     p_amount, coalesce(p_paid_at,now()), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.admin_record_business_payment(uuid,numeric,text,timestamptz) from public;
grant execute on function public.admin_record_business_payment(uuid,numeric,text,timestamptz) to authenticated;
