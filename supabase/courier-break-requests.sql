-- MotoMAX Kurye: yönetici onaylı mola talepleri
create table if not exists public.courier_break_requests (
 id uuid primary key default gen_random_uuid(),
 courier_id uuid not null references public.profiles(id) on delete cascade,
 duration_minutes integer not null check (duration_minutes in (5,15,45)),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 requested_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references public.profiles(id),
 expires_at timestamptz
);
create index if not exists courier_break_requests_courier_time_idx on public.courier_break_requests(courier_id,requested_at desc);
alter table public.courier_break_requests enable row level security;
drop policy if exists courier_break_read_own on public.courier_break_requests;
create policy courier_break_read_own on public.courier_break_requests for select to authenticated using (courier_id=auth.uid() and public.current_role()='courier');
drop policy if exists courier_break_admin_read on public.courier_break_requests;
create policy courier_break_admin_read on public.courier_break_requests for select to authenticated using (public.current_role()='admin');
grant select on public.courier_break_requests to authenticated;

create or replace function public.courier_request_break(p_duration_minutes integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if public.current_role()<>'courier' then raise exception 'Bu işlem yalnızca kurye hesabıyla yapılabilir'; end if;
 if p_duration_minutes not in (5,15,45) then raise exception 'Mola süresi 5, 15 veya 45 dakika olmalı'; end if;
 if not exists(select 1 from public.courier_presence where courier_id=auth.uid() and is_online=true and updated_at>now()-interval '2 minutes') then
  raise exception 'Mola talebi için önce çevrimiçi olmalısın';
 end if;
 if exists(select 1 from public.courier_break_requests where courier_id=auth.uid() and status='pending') then raise exception 'Zaten bekleyen bir mola talebin var'; end if;
 if exists(select 1 from public.courier_break_requests where courier_id=auth.uid() and status='approved' and expires_at>now()) then raise exception 'Zaten moladasın'; end if;
 insert into public.courier_break_requests(courier_id,duration_minutes) values(auth.uid(),p_duration_minutes) returning id into v_id;
 return v_id;
end; $$;
revoke all on function public.courier_request_break(integer) from public;
grant execute on function public.courier_request_break(integer) to authenticated;

create or replace function public.admin_review_break_request(p_request_id uuid,p_decision text)
returns void language plpgsql security definer set search_path='' as $$
declare v_req public.courier_break_requests%rowtype;
begin
 if public.current_role()<>'admin' then raise exception 'Yönetici yetkisi gerekir'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'Geçersiz karar'; end if;
 select * into v_req from public.courier_break_requests where id=p_request_id for update;
 if not found then raise exception 'Mola talebi bulunamadı'; end if;
 if v_req.status<>'pending' then raise exception 'Bu talep zaten değerlendirilmiş'; end if;
 update public.courier_break_requests set status=p_decision,reviewed_at=now(),reviewed_by=auth.uid(),
  expires_at=case when p_decision='approved' then now()+(v_req.duration_minutes||' minutes')::interval else null end
 where id=p_request_id;
end; $$;
revoke all on function public.admin_review_break_request(uuid,text) from public;
grant execute on function public.admin_review_break_request(uuid,text) to authenticated;
