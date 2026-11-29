-- MotoMAX: manuel vardiya baslatma/bitirme ve yonetici vardiya takibi
create table if not exists public.courier_shifts(
 id uuid primary key default gen_random_uuid(),
 courier_id uuid not null references public.profiles(id) on delete cascade,
 started_at timestamptz not null default now(),
 ended_at timestamptz,
 check(ended_at is null or ended_at >= started_at)
);
create index if not exists courier_shifts_started_idx on public.courier_shifts(started_at desc);
create index if not exists courier_shifts_courier_idx on public.courier_shifts(courier_id,started_at desc);
create unique index if not exists courier_shifts_one_open_per_courier on public.courier_shifts(courier_id) where ended_at is null;
alter table public.courier_shifts enable row level security;
drop policy if exists courier_shifts_read_own on public.courier_shifts;
create policy courier_shifts_read_own on public.courier_shifts for select to authenticated using(courier_id=auth.uid() and public.current_role()='courier');
drop policy if exists courier_shifts_admin_read on public.courier_shifts;
create policy courier_shifts_admin_read on public.courier_shifts for select to authenticated using(public.current_role()='admin');
grant select on public.courier_shifts to authenticated;

create or replace function public.courier_start_shift()
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if auth.uid() is null or coalesce(public.current_role()::text,'')<>'courier' then raise exception 'Vardiya başlatmak için kurye hesabı gerekir'; end if;
 if exists(select 1 from public.courier_shifts where courier_id=auth.uid() and ended_at is null) then raise exception 'Zaten açık bir vardiyan var'; end if;
 insert into public.courier_shifts(courier_id,started_at) values(auth.uid(),now()) returning id into v_id;
 return v_id;
end; $$;

create or replace function public.courier_end_shift()
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(public.current_role()::text,'')<>'courier' then raise exception 'Vardiya bitirmek için kurye hesabı gerekir'; end if;
 update public.courier_shifts set ended_at=now() where courier_id=auth.uid() and ended_at is null;
 if not found then raise exception 'Açık vardiyan bulunamadı'; end if;
end; $$;

revoke all on function public.courier_start_shift() from public;
revoke all on function public.courier_end_shift() from public;
grant execute on function public.courier_start_shift() to authenticated;
grant execute on function public.courier_end_shift() to authenticated;
