-- Manual reference from Vercel Last 30 days, replaces previous estimate.
create table public.nk_cpu_reference (
 singleton boolean primary key default true check(singleton),
 provider_ms bigint not null check(provider_ms>=0),
 recorded timestamptz not null, in_hour bigint not null
);
alter table public.nk_cpu_reference enable row level security;
revoke all on public.nk_cpu_reference from public,anon,authenticated,service_role;
grant select,insert,update on public.nk_cpu_reference to service_role;
drop function public.nk_cpu_sample(bigint,boolean);
create function public.nk_cpu_sample(p_ms bigint default 0, p_manual boolean default null, p_provider_ms bigint default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 t timestamptz := clock_timestamp();
 h timestamptz := date_trunc('hour',t,'UTC');
 midnight timestamptz := date_trunc('day',t,'Asia/Ho_Chi_Minh');
 d bigint; m bigint; flags public.nk_cpu_notice%rowtype;
 ref public.nk_cpu_reference%rowtype;
begin
 if p_ms is null or p_ms<0 or p_provider_ms<0 then raise exception 'invalid CPU sample';end if;
 select * into strict flags from public.nk_cpu_notice where singleton for update;
 if p_ms>0 then
  insert into public.nk_cpu_hours as cpu(bucket,elapsed_ms) values(h,p_ms)
  on conflict(bucket) do update set elapsed_ms=cpu.elapsed_ms+excluded.elapsed_ms;
 end if;
 delete from public.nk_cpu_hours where bucket<h-interval '720 hours';
 if p_provider_ms is not null then
  insert into public.nk_cpu_reference(provider_ms,recorded,in_hour)
  values(p_provider_ms,t,coalesce((select elapsed_ms from public.nk_cpu_hours where bucket=h),0))
  on conflict(singleton) do update set provider_ms=excluded.provider_ms,recorded=t,in_hour=excluded.in_hour;
 end if;
 select * into ref from public.nk_cpu_reference where singleton;
 select coalesce(sum(elapsed_ms) filter(where bucket>=midnight),0),coalesce(sum(elapsed_ms),0)
 into d,m from public.nk_cpu_hours;
 if ref.recorded>t-interval '720 hours' then
  select ref.provider_ms+greatest(0,coalesce(sum(elapsed_ms),0)-ref.in_hour) into m
  from public.nk_cpu_hours where bucket>=date_trunc('hour',ref.recorded,'UTC');
 end if;
 if flags.rolling<>(m>=12960000) or flags.daily
    or (p_manual is not null and flags.manual<>p_manual) then
  update public.nk_cpu_notice set daily=false,rolling=(m>=12960000),
   manual=coalesce(p_manual,manual),changed_at=clock_timestamp()
  where singleton returning * into flags;
 end if;
 return to_jsonb(flags)||jsonb_build_object('dayMs',d,'rollingMs',m,'reference',ref.provider_ms,'recorded',ref.recorded,'checked',t);
end $$;
revoke all on function public.nk_cpu_sample(bigint,boolean,bigint) from public,anon,authenticated;
grant execute on function public.nk_cpu_sample(bigint,boolean,bigint) to service_role;
