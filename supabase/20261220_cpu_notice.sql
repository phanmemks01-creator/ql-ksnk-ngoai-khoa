-- Per-project processing estimates only. No identifiers, request bodies or billing tokens.
create table public.nk_cpu_hours (
 bucket timestamptz primary key,
 elapsed_ms bigint not null check (elapsed_ms >= 0)
);
create table public.nk_cpu_notice (
 singleton boolean primary key default true check(singleton),
 daily boolean not null default false,
 rolling boolean not null default false,
 manual boolean not null default false,
 changed_at timestamptz not null default clock_timestamp()
);
insert into public.nk_cpu_notice(singleton) values (true);
alter table public.nk_cpu_hours enable row level security;
alter table public.nk_cpu_notice enable row level security;
revoke all on public.nk_cpu_hours,public.nk_cpu_notice from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.nk_cpu_hours to service_role;
grant select,update on public.nk_cpu_notice to service_role;
grant select on public.nk_cpu_notice to authenticated;
create policy nk_notice_internal on public.nk_cpu_notice for select to authenticated
 using ((select public.nk_my_person()) is not null);
alter publication supabase_realtime add table public.nk_cpu_notice;
create function public.nk_cpu_sample(p_ms bigint default 0, p_manual boolean default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 t timestamptz := clock_timestamp();
 h timestamptz := date_trunc('hour',t,'UTC');
 midnight timestamptz := date_trunc('day',t,'Asia/Ho_Chi_Minh');
 d bigint; m bigint; first_sample timestamptz;
 flags public.nk_cpu_notice%rowtype;
begin
 if p_ms is null or p_ms < 0 then raise exception 'invalid CPU sample'; end if;
 select * into strict flags from public.nk_cpu_notice where singleton for update;
 if p_ms>0 then
  insert into public.nk_cpu_hours as cpu(bucket,elapsed_ms) values(h,p_ms)
  on conflict(bucket) do update set elapsed_ms=cpu.elapsed_ms+excluded.elapsed_ms;
 end if;
 -- Include the entire boundary hour conservatively.
 delete from public.nk_cpu_hours where bucket<h-interval '720 hours';
 select coalesce(sum(elapsed_ms) filter(where bucket>=midnight),0),
 coalesce(sum(elapsed_ms),0),min(bucket) into d,m,first_sample from public.nk_cpu_hours;
 if flags.daily<>(d>=432000) or flags.rolling<>(m>=12960000)
    or (p_manual is not null and flags.manual<>p_manual) then
  update public.nk_cpu_notice set daily=(d>=432000),rolling=(m>=12960000),
   manual=coalesce(p_manual,manual),changed_at=clock_timestamp()
  where singleton returning * into flags;
 end if;
 return to_jsonb(flags)||jsonb_build_object('dayMs',d,'rollingMs',m,'since',first_sample,'checked',t);
end $$;
revoke all on function public.nk_cpu_sample(bigint,boolean) from public,anon,authenticated;
grant execute on function public.nk_cpu_sample(bigint,boolean) to service_role;
