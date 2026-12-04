-- ACİL GERİ ALMA: MotoMAX panellerine erişimi engelleyebilecek
-- son eklenen özel RLS politikalarını kaldırır.
-- Supabase SQL Editor'de çalıştırın.

drop policy if exists "courier_read_assigned_business_phone" on public.profiles;
drop policy if exists "business_read_owner_admin_or_assigned_courier" on public.businesses;
drop policy if exists "business_read_owner_or_admin" on public.businesses;
