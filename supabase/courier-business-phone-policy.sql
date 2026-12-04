-- Kurye, yalnızca kendisine atanmış siparişlerin işletme profil telefonunu
-- ve işletme adres/harita konumunu okuyabilir.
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

drop policy if exists "business_read_owner_or_admin" on public.businesses;
create policy "business_read_owner_admin_or_assigned_courier"
on public.businesses
for select
to authenticated
using (
  profile_id = (select auth.uid())
  or public.current_role() = 'admin'
  or exists (
    select 1
    from public.orders o
    where o.business_id = businesses.id
      and o.courier_id = (select auth.uid())
  )
);
