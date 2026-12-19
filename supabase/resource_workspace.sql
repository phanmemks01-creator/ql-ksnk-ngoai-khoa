set local lock_timeout='4s';
alter table public.nk_resources
 add column if not exists info jsonb not null default '{}',
 add column if not exists rev int not null default 1,
 add column if not exists archived timestamptz,
 add column if not exists changed timestamptz not null default now();
grant update on public.nk_resources to service_role;
create index if not exists nk_resource_owner on public.nk_resources(owner,kind,starts desc);
create index if not exists nk_resource_active on public.nk_resources(kind,starts) where archived is null;
create table if not exists public.nk_resource_log(
 resource uuid not null references public.nk_resources(id) on delete restrict,rev int not null,
 modified timestamptz default now(),snapshot jsonb not null,primary key(resource,rev));
alter table public.nk_resource_log enable row level security;
revoke all on public.nk_resource_log from public,anon,authenticated;
grant select on public.nk_resource_log to service_role;
create or replace function public.nk_resource_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.nk_resource_log(resource,rev,snapshot) values(old.id,old.rev,to_jsonb(old));
 new.rev=old.rev+1;new.changed=clock_timestamp();return new;
end $$;
revoke all on function public.nk_resource_history() from public,anon,authenticated;
create trigger nk_resource_revisions before update on public.nk_resources for each row execute function public.nk_resource_history();
create function public.nk_resource_feed(who uuid,category text,trash boolean,term text,folder text,since_at timestamptz,until_at timestamptz,off_rows int)
returns setof public.nk_resources language sql stable security invoker set search_path='' as $$
 select r.* from public.nk_resources r
 where r.kind=category and (r.owner=who or (not trash and r.guests @> array[who]))
 and (r.archived is not null)=trash
 and (term='' or strpos(lower(r.title||' '||r.detail||' '||coalesce(r.info->>'minutes','')),lower(term))>0)
 and (folder='' or coalesce(r.info->>'folder','Chung')=folder)
 and (since_at is null or coalesce(r.ends,r.starts)>since_at) and (until_at is null or r.starts<until_at)
 order by case when category='meeting' then starts end asc, changed desc,id limit 51 offset greatest(off_rows,0)
$$;
revoke all on function public.nk_resource_feed(uuid,text,boolean,text,text,timestamptz,timestamptz,int) from public,anon,authenticated;
grant execute on function public.nk_resource_feed(uuid,text,boolean,text,text,timestamptz,timestamptz,int) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('nk-library','nk-library',false,3145728,array['application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
grant insert,delete on public.nk_identity to service_role;
create function public.nk_unlink_revoked() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not new.active or new.version is distinct from old.version or new.credential is distinct from old.credential then
  delete from public.nk_identity where person=new.id;
 end if;
 return null;
end $$;
revoke all on function public.nk_unlink_revoked() from public,anon,authenticated;
create trigger nk_reset_login after update of active,version,credential on public.cx_people for each row execute function public.nk_unlink_revoked();
create function public.nk_resource_signal() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.nk_signal(person,kind)
 select distinct i.person,'resource' from public.nk_identity i
 where i.person=any(array[new.owner]||new.guests||coalesce(old.guests,'{}'::uuid[]))
 on conflict(person) do update set kind='resource',changed=clock_timestamp();
 return null;
end $$;
revoke all on function public.nk_resource_signal() from public,anon,authenticated;
create trigger nk_resource_changed after insert or update on public.nk_resources for each row execute function public.nk_resource_signal();
