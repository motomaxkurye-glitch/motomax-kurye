-- Kurye, yalnızca kendisine atanmış siparişlerin işletme telefonunu okuyabilir.
-- Supabase SQL Editor üzerinden bir kez çalıştırın.
drop policy if exists "courier_read_assigned_business_phone" on public.profiles;
create policy "courier_read_assigned_business_phone"
on public.profiles
for select
to authenticated
using (
  exists (
    select 1
    from public.businesses b
    join public.orders o on o.business_id = b.id
    where b.profile_id = profiles.id
      and o.courier_id = (select auth.uid())
  )
);
