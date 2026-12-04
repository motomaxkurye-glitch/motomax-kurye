-- MotoMAX Kurye: şef kurye atama
-- Supabase SQL Editor içinde bir kez çalıştırın.

alter table public.profiles
  add column if not exists is_courier_chief boolean not null default false;

create or replace function public.admin_set_courier_chief(
  p_courier_id uuid,
  p_is_chief boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_role() is distinct from 'admin'::public.account_role then
    raise exception 'Bu işlem için yönetici yetkisi gerekir';
  end if;

  if p_is_chief is null then
    raise exception 'Şeflik durumu belirtilmelidir';
  end if;

  update public.profiles
  set is_courier_chief = p_is_chief,
      updated_at = now()
  where id = p_courier_id
    and role = 'courier'
    and status = 'approved';

  if not found then
    raise exception 'Onaylı kurye bulunamadı';
  end if;
end;
$$;

revoke all on function public.admin_set_courier_chief(uuid, boolean) from public;
grant execute on function public.admin_set_courier_chief(uuid, boolean) to authenticated;
