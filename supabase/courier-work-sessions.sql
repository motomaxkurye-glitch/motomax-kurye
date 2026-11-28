-- MotoMAX Kurye raporlari: haftalik calisma oturumlarini kaydet
create table if not exists public.courier_work_sessions(
 id uuid primary key default gen_random_uuid(),
 courier_id uuid not null references public.profiles(id) on delete cascade,
 started_at timestamptz not null default now(),
 ended_at timestamptz,
 check(ended_at is null or ended_at>=started_at)
);
create index if not exists courier_work_sessions_courier_started_idx on public.courier_work_sessions(courier_id,started_at desc);
alter table public.courier_work_sessions enable row level security;
drop policy if exists courier_work_sessions_read_own on public.courier_work_sessions;
create policy courier_work_sessions_read_own on public.courier_work_sessions for select to authenticated using(courier_id=auth.uid() and public.current_role()='courier');
grant select on public.courier_work_sessions to authenticated;

create or replace function public.track_courier_work_session()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.is_online then
   insert into public.courier_work_sessions(courier_id,started_at) values(new.courier_id,new.updated_at);
  end if;
  return new;
 end if;
 if old.is_online is distinct from new.is_online then
  if new.is_online then
   if not exists(select 1 from public.courier_work_sessions where courier_id=new.courier_id and ended_at is null) then
    insert into public.courier_work_sessions(courier_id,started_at) values(new.courier_id,new.updated_at);
   end if;
  else
   update public.courier_work_sessions set ended_at=new.updated_at where courier_id=new.courier_id and ended_at is null;
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists courier_work_session_tracker on public.courier_presence;
create trigger courier_work_session_tracker after insert or update of is_online on public.courier_presence for each row execute function public.track_courier_work_session();

-- Migration uygulanırken zaten çevrimiçi olan kuryeler için açık oturum oluştur.
insert into public.courier_work_sessions(courier_id,started_at)
select cp.courier_id,cp.updated_at from public.courier_presence cp
where cp.is_online and cp.updated_at>now()-interval '2 minutes'
and not exists(select 1 from public.courier_work_sessions ws where ws.courier_id=cp.courier_id and ws.ended_at is null);
