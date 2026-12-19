-- Apply only to the verified staging database after CONNECT. No automatic account links.
begin;
create table public.nk_identity(uid uuid primary key references auth.users on delete cascade,person uuid unique not null references public.cx_people on delete cascade);
create table public.nk_signal(person uuid primary key references public.cx_people on delete cascade, kind text not null, changed timestamptz not null default clock_timestamp());
alter table public.nk_identity enable row level security;
alter table public.nk_signal enable row level security;
revoke all on public.nk_identity, public.nk_signal from anon, authenticated, public;
grant select on public.nk_signal to authenticated;
grant select on public.nk_identity to service_role;
create function public.nk_my_person() returns uuid stable language sql security definer set search_path='' as $$
 select i.person from public.nk_identity i join public.cx_people p on p.id=i.person where uid=auth.uid() and p.active and p.unit='general' and not p.pending_login
$$;
revoke all on function public.nk_my_person() from public,anon;
grant execute on function public.nk_my_person() to authenticated;
create policy personal_signal on public.nk_signal for select to authenticated using(person=(select public.nk_my_person()));
create function public.nk_ping() returns trigger language plpgsql security definer set search_path='' as $$
declare t public.cx_threads;
begin
 if tg_op='DELETE' then t:=old; else t:=new; end if;
 insert into public.nk_signal(person,kind)
 select distinct p.id,t.kind from public.cx_people p join public.nk_identity i on i.person=p.id
 where p.active and p.unit='general' and p.id=any(array[t.owner_id]||t.performers||t.observers)
 on conflict(person) do update set kind=excluded.kind,changed=clock_timestamp();
 return null;
end $$;
revoke all on function public.nk_ping() from public,anon,authenticated;
create trigger nk_notify after insert or update or delete on public.cx_threads for each row execute function public.nk_ping();
alter publication supabase_realtime add table public.nk_signal;
create index if not exists nk_session_expiry on public.cx_sessions(expires);
create index if not exists nk_work_page on public.cx_threads(kind,updated desc,id);
create index if not exists nk_thread_owner on public.cx_threads(owner_id,updated desc);
create table public.nk_resources(
 id uuid primary key default gen_random_uuid(),owner uuid not null references public.cx_people,
 kind text not null check(kind in ('meeting','document')),title text not null,detail text not null,
 starts timestamptz not null,ends timestamptz, guests uuid[] not null default '{}',
 check(kind='document' or ends>starts));
alter table public.nk_resources enable row level security;
revoke all on public.nk_resources from public,anon,authenticated;
grant select,insert,delete on public.nk_resources to service_role;
create index nk_resources_page on public.nk_resources(kind,starts,id);
create index nk_guests on public.nk_resources using gin(guests);
create function public.nk_resource_page(who uuid,category text,off_rows int) returns setof public.nk_resources
language sql stable security invoker set search_path='' as $$
 select r.* from public.nk_resources r where r.kind=category and (r.owner=who or r.guests @> array[who])
 order by case when category='meeting' then starts end asc, starts desc,id limit 21 offset greatest(off_rows,0)
$$;
revoke all on function public.nk_resource_page(uuid,text,int) from public,anon,authenticated;
grant execute on function public.nk_resource_page(uuid,text,int) to service_role;
commit;
