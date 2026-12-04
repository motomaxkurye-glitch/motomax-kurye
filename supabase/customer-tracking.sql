-- Customer tracking links and safe public tracking endpoint.
-- Run this once in Supabase SQL Editor after live-tracking.sql is installed.

alter table public.orders
  add column if not exists customer_tracking_token uuid not null default gen_random_uuid(),
  add column if not exists tracking_sms_sent_at timestamptz;

update public.orders
set customer_tracking_token = gen_random_uuid()
where customer_tracking_token is null;

alter table public.orders
  alter column customer_tracking_token set not null;

create unique index if not exists orders_customer_tracking_token_uidx
  on public.orders(customer_tracking_token);

create or replace function public.customer_track_order(p_token uuid)
returns table(
  order_number text,
  status text,
  latitude double precision,
  longitude double precision,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.order_number::text,
    o.status::text,
    case when o.status::text = 'picked_up' then l.latitude else null end,
    case when o.status::text = 'picked_up' then l.longitude else null end,
    case when o.status::text = 'picked_up' then l.updated_at else null end
  from public.orders o
  left join public.courier_locations l
    on l.order_id = o.id
   and l.courier_id = o.courier_id
   and o.status::text = 'picked_up'
  where o.customer_tracking_token = p_token
  limit 1;
$$;

revoke all on function public.customer_track_order(uuid) from public;
grant execute on function public.customer_track_order(uuid) to anon, authenticated;
