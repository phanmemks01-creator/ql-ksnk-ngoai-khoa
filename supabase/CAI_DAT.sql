begin;
-- Chỉ dùng cho dự án Ngoại khoa đã kiểm tra trước khi cài mới.
-- Nếu đã có đối tượng nghiệp vụ, dừng toàn bộ giao dịch để bảo toàn dữ liệu.
do $$ begin
 if exists (
  select 1 from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname ~ '^(ksnk|cx|nk)_'
 ) or exists (
  select 1 from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname ~ '^(ksnk|cx|nk)_'
 ) then
  raise exception 'Cơ sở dữ liệu đã có hệ thống KSNK hoặc đã cài một phần. Hãy kiểm tra trước khi nâng cấp.';
 end if;
 if exists (select 1 from storage.buckets where id in ('documents','connect-files')) then
  raise exception 'Kho tệp đã tồn tại. Hãy kiểm tra kho hiện có trước khi cài mới.';
 end if;
end $$;

create extension if not exists pgcrypto;
create table if not exists ksnk_legacy_rows(
 id bigint generated always as identity primary key,
 sheet_name text not null,
 row_no integer not null,
 legacy_id text,
 data jsonb not null,
 imported_at timestamptz not null default now(),
 unique(sheet_name,row_no)
);
create index if not exists ksnk_legacy_rows_sheet_idx on ksnk_legacy_rows(sheet_name);
alter table ksnk_legacy_rows enable row level security;

create table if not exists ksnk_settings(
 id integer primary key default 1 check(id=1),
 hospital_name text not null default 'BỆNH VIỆN 115',
 password_hash text,
 updated_at timestamptz not null default now()
);
alter table ksnk_settings enable row level security;

create table if not exists ksnk_evidence(
 id uuid primary key default gen_random_uuid(),
 module text not null,
 legacy_id text not null,
 file_name text not null,
 storage_path text not null,
 mime_type text,
 created_at timestamptz not null default now()
);
alter table ksnk_evidence enable row level security;
-- Script-parity migration for the Vercel application.
-- It is additive: it never truncates, deletes, or rewrites legacy rows.

create extension if not exists pgcrypto;

create table if not exists public.ksnk_legacy_rows(
  id bigint generated always as identity primary key,
  sheet_name text not null,
  row_no integer not null,
  legacy_id text,
  data jsonb not null default '{}'::jsonb,
  imported_at timestamptz not null default now(),
  unique(sheet_name,row_no)
);

create table if not exists public.ksnk_settings(
  id integer primary key default 1 check(id=1),
  hospital_name text not null default 'BỆNH VIỆN 115',
  password_hash text,
  updated_at timestamptz not null default now()
);

create table if not exists public.ksnk_evidence(
  id uuid primary key default gen_random_uuid(),
  module text not null,
  legacy_id text not null,
  file_name text not null,
  storage_path text not null,
  mime_type text,
  created_at timestamptz not null default now()
);

create index if not exists ksnk_legacy_rows_sheet_row_idx on public.ksnk_legacy_rows(sheet_name,row_no);
create index if not exists ksnk_legacy_rows_legacy_id_idx on public.ksnk_legacy_rows(legacy_id);
create index if not exists ksnk_legacy_rows_data_gin_idx on public.ksnk_legacy_rows using gin(data);
create index if not exists ksnk_legacy_rows_data_search_idx on public.ksnk_legacy_rows using gin(to_tsvector('simple',data::text));
create index if not exists ksnk_evidence_lookup_idx on public.ksnk_evidence(module,legacy_id,created_at desc);

alter table public.ksnk_legacy_rows enable row level security;
alter table public.ksnk_settings enable row level security;
alter table public.ksnk_evidence enable row level security;

insert into public.ksnk_settings(id,hospital_name)
values(1,'BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN')
on conflict (id) do nothing;

insert into storage.buckets(id,name,public)
values('documents','documents',false)
on conflict (id) do update set public=excluded.public;
-- Tăng tốc tìm kiếm toàn văn trên dữ liệu Apps Script đã nhập.
alter table public.ksnk_legacy_rows
  add column if not exists data_search tsvector
  generated always as (to_tsvector('simple'::regconfig, coalesce(data::text, ''))) stored;
create index if not exists ksnk_legacy_rows_search_idx
  on public.ksnk_legacy_rows using gin(data_search);
create index if not exists ksnk_evidence_lookup_idx
  on public.ksnk_evidence(module, legacy_id, created_at desc);

-- Bucket riêng tư: tệp chỉ được đọc bằng URL ký ngắn hạn từ API máy chủ.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('documents','documents',false,8388608,array['image/jpeg','image/png','image/webp','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict(id) do update set
 public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- Persistent read state and event history for the Alerts module.
-- The migration is additive and does not change legacy application rows.

create extension if not exists pgcrypto;

create table if not exists public.ksnk_alert_states(
  alert_key text primary key,
  recipient_key text not null default 'ALL',
  target text not null default 'alerts',
  kind text not null default 'THÔNG BÁO',
  level text not null default '',
  alert_date text not null default '',
  title text not null default '',
  message text not null default '',
  instruction text not null default '',
  person text not null default '',
  person_id text not null default '',
  manager_name text not null default '',
  manager_id text not null default '',
  row_no integer,
  entity_id text not null default '',
  notification_audience text not null default '',
  notification_type text not null default '',
  approval_status text not null default '',
  payload jsonb not null default '{}'::jsonb,
  persistent boolean not null default false,
  read_at timestamptz,
  read_by text,
  dismissed_at timestamptz,
  dismissed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ksnk_alert_states_recipient_read_idx
  on public.ksnk_alert_states(recipient_key, read_at, updated_at desc);
create index if not exists ksnk_alert_states_persistent_idx
  on public.ksnk_alert_states(persistent, created_at desc);
create index if not exists ksnk_alert_states_entity_idx
  on public.ksnk_alert_states(target, entity_id, notification_type);

alter table public.ksnk_alert_states enable row level security;
create table if not exists cx_people (
 id uuid primary key default gen_random_uuid(), username text unique not null, name text not null,
 unit text not null check(unit in ('company','general')), admin boolean not null default false,
 active boolean not null default true, credential text not null, version uuid not null default gen_random_uuid()
);
create table if not exists cx_sessions (
 token text primary key, person uuid not null references cx_people, version uuid not null, expires timestamptz not null
);
create table if not exists cx_attempts (bucket text primary key, hits int not null, expires timestamptz not null);
create or replace function cx_attempt(k text) returns int language plpgsql as $$
declare n int;
begin
 delete from cx_attempts where expires < now();
 insert into cx_attempts values(k,1,now()+interval '2 minutes')
 on conflict(bucket) do update set hits=cx_attempts.hits+1 returning hits into n;
 return n;
end $$;
create table if not exists cx_threads (
 id uuid primary key, kind text not null check(kind in ('task','reminder','chat')), title text not null,
 owner_id uuid not null references cx_people, performers uuid[] not null, observers uuid[] not null,
 units text[] not null, due date, note text not null default '', status text not null default 'Mới',
 seq integer not null default 0, updated timestamptz not null default now(), pair_key text unique
);
create table if not exists cx_messages (
 thread uuid not null references cx_threads, seq int not null, sender uuid not null references cx_people,
 body text not null, files jsonb not null default '[]', sent timestamptz not null default now(),
 request_id uuid not null, primary key(thread,seq), unique(thread,sender,request_id)
);
create table if not exists cx_reads (
 thread uuid not null references cx_threads, person uuid not null references cx_people, seq int not null,
 primary key(thread,person)
);
create or replace function cx_append(t uuid,who uuid,txt text,attachments jsonb,rid uuid,new_status text default null)
returns void language plpgsql as $$
declare n int;
begin
 perform 1 from cx_threads where id=t for update;
 if exists(select 1 from cx_messages where thread=t and sender=who and request_id=rid) then return; end if;
 update cx_threads set seq=seq+1,updated=now(),status=coalesce(new_status,status) where id=t returning seq into n;
 insert into cx_messages(thread,seq,sender,body,files,request_id) values(t,n,who,txt,attachments,rid);
end $$;
create or replace function cx_read(t uuid,who uuid,n int) returns void language sql as $$
 insert into cx_reads values(t,who,n) on conflict(thread,person) do update set seq=greatest(cx_reads.seq,excluded.seq)
$$;
create or replace function cx_create(t uuid,k text,label text,who uuid,p uuid[],o uuid[],u text[],d date,details text,pk text,attachments jsonb)
returns uuid language plpgsql as $$
declare created uuid;
begin
 insert into cx_threads(id,kind,title,owner_id,performers,observers,units,due,note,pair_key)
 values(t,k,label,who,p,o,u,d,details,pk) on conflict do nothing returning id into created;
 if created is null then
  select id into created from cx_threads where (id=t and owner_id=who) or (pk is not null and pair_key=pk);
  if created is null then raise exception 'Trùng mã'; end if;
  return created;
 end if;
 perform cx_append(t,who,case k when 'chat' then 'Mở cuộc trao đổi' when 'task' then 'Đã giao việc' else 'Đã tạo nhắc việc' end,attachments,t);
 return t;
end $$;
create index if not exists cx_threads_units on cx_threads using gin(units);
create index if not exists cx_sessions_exp on cx_sessions(expires);
do $$ declare tbl text; fn regprocedure;
begin
 foreach tbl in array array['cx_people','cx_sessions','cx_attempts','cx_threads','cx_messages','cx_reads'] loop
 execute format('alter table %I enable row level security',tbl);
 execute format('revoke all on %I from public,anon,authenticated',tbl);
 execute format('grant all on %I to service_role',tbl);
 end loop;
 for fn in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in ('cx_attempt','cx_read','cx_create','cx_append') loop
 execute format('revoke all on function %s from public,anon,authenticated',fn);
 execute format('grant execute on function %s to service_role',fn);
 end loop;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('connect-files','connect-files',false,8388608,array['image/jpeg','image/png','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict(id) do nothing;
create or replace function cx_board(who uuid,scope text,screen text,skip_rows int default 0)
returns table(item jsonb,unread bigint) language sql stable as $$
 select to_jsonb(t),case when who=t.owner_id or who=any(t.performers||t.observers) then
 (select count(*) from cx_messages m where m.thread=t.id and m.seq>coalesce(r.seq,0) and m.sender<>who) else 0 end
 from cx_threads t join cx_people a on a.id=who and a.active
 left join cx_reads r on r.thread=t.id and r.person=who
 where (a.unit='company' or a.unit=any(t.units))
 and (scope='all' or scope=any(t.units))
 and ((a.admin and t.kind<>'chat') or who=t.owner_id or who=any(t.performers||t.observers))
 and (screen='all' or t.kind=screen)
 order by t.updated desc,t.id limit 80 offset greatest(skip_rows,0)
$$;
create or replace function cx_badges(who uuid,scope text) returns table(kind text,unread bigint)
language sql stable as $$
 select t.kind,count(*) from cx_threads t join cx_people a on a.id=who and a.active
 left join cx_reads r on r.person=who and r.thread=t.id
 join cx_messages m on m.thread=t.id and m.seq>coalesce(r.seq,0) and m.sender<>who
 where (a.unit='company' or a.unit=any(t.units)) and (scope='all' or scope=any(t.units))
 and (who=t.owner_id or who=any(t.performers||t.observers)) group by t.kind
$$;
revoke all on function cx_board(uuid,text,text,int),cx_badges(uuid,text) from public,anon,authenticated;
grant execute on function cx_board(uuid,text,text,int),cx_badges(uuid,text) to service_role;
alter table cx_people add column if not exists legacy_operator boolean not null default false;
create or replace function cx_due(who uuid,scope text) returns table(kind text,quantity bigint)
language sql stable as $$
 select t.kind,count(*) from cx_threads t join cx_people a on a.id=who and a.active
 where (a.unit='company' or a.unit=any(t.units)) and (scope='all' or scope=any(t.units))
 and who=any(t.performers) and t.kind<>'chat' and t.status<>'Hoàn thành'
 and t.due<=(now() at time zone 'Asia/Ho_Chi_Minh')::date group by t.kind
$$;
create or replace function cx_edit(t uuid,who uuid,label text,details text,d date,expected int,rid uuid)
returns boolean language plpgsql as $$
declare n int;
begin
 select seq into n from cx_threads where id=t and owner_id=who and kind<>'chat' for update;
 if n is null then return false; end if;
 if exists(select 1 from cx_messages where thread=t and sender=who and request_id=rid) then return true; end if;
 if n<>expected then return false; end if;
 update cx_threads set title=label,note=details,due=d where id=t;
 perform cx_append(t,who,'Đã cập nhật nội dung công việc','[]',rid);
 return true;
end $$;
revoke all on function cx_due(uuid,text),cx_edit(uuid,uuid,text,text,date,int,uuid) from public,anon,authenticated;
grant execute on function cx_due(uuid,text),cx_edit(uuid,uuid,text,text,date,int,uuid) to service_role;
grant all on public.ksnk_legacy_rows,public.ksnk_settings,public.ksnk_evidence,public.ksnk_alert_states to service_role;
grant usage,select on sequence public.ksnk_legacy_rows_id_seq to service_role;
-- Run inside the CONNECT schema. The original workbook belongs to Da khoa.
create or replace function cx_key(v text) returns text language sql immutable as $$
 select lower(regexp_replace(trim(coalesce(v,'')),'[[:space:]]+',' ','g'))
$$;
create or replace function cx_source_unit(d jsonb) returns text language sql immutable as $$
 select case cx_key(coalesce(nullif(d->>'unitId',''),nullif(d->>'Đơn vị',''),d->>'Bệnh viện'))
 when '' then 'general' when 'general' then 'general' when 'ngoại khoa' then 'general'
 when 'bệnh viện ngoại khoa 115 nghệ an' then 'general' 
 
 when 'company' then 'company' when 'tổng công ty' then 'company'
 when 'công ty cổ phần bệnh viện 115 nghệ an' then 'company' end
$$;
create or replace view cx_staff_catalog with (security_invoker=true) as
 select id as source_id,row_no,cx_source_unit(data) as unit,cx_key(data->>'Mã NV') as code,
 trim(coalesce(nullif(data->>'Họ và tên',''),data->>'Họ tên','')) as name,
 coalesce(data->>'Bộ phận','') as department,
 count(*) over(partition by cx_source_unit(data),cx_key(data->>'Mã NV')) as copies
 from ksnk_legacy_rows where sheet_name='DM_NHANVIEN';
alter table cx_people add column if not exists staff_code text;
alter table cx_people add column if not exists department text not null default '';
create unique index if not exists cx_person_staff_key on cx_people(unit,staff_code) where staff_code is not null;

create table if not exists cx_work_people (
 source_id bigint references ksnk_legacy_rows(id) on delete cascade,
 unit text not null, role text not null, token text not null, match_code boolean not null,
 staff_code text, primary key(source_id,role,token,match_code)
);
create index if not exists cx_work_by_staff on cx_work_people(unit,staff_code);
alter table cx_work_people enable row level security;
create or replace function cx_roles(sheet text,d jsonb)
returns table(role text,token text,match_code boolean) language plpgsql immutable as $$
declare code text;
begin
 if sheet='GIAO VIỆC' then
 code:=coalesce(nullif(d->>'Mã NV',''),nullif(d->>'Mã nhân viên',''),nullif(d->>'Mã người thực hiện',''),nullif(d->>'Mã người chịu trách nhiệm',''),nullif(d->>'staffId',''));
 if code is not null then
 return query select 'Người thực hiện'::text,cx_key(code),true;
 else
 return query select distinct 'Người thực hiện'::text,cx_key(v),false from regexp_split_to_table(coalesce(nullif(d->>'Người thực hiện',''),d->>'Người chịu trách nhiệm',''),'[,;|]+') v;
 end if;
 return query select 'Người giao'::text,cx_key(coalesce(nullif(d->>'Người giao việc',''),nullif(d->>'Người giao',''),d->>'Người tạo')),false;
 elsif sheet='NHAC_VIEC_GHI_CHU' then
 return query select distinct 'Người liên quan'::text,cx_key(v),false from regexp_split_to_table(coalesce(d->>'NGƯỜI LIÊN QUAN',d->>'Người liên quan',''),'[,;|\n]+') v;
 end if;
end $$;
create or replace function cx_index_work(r ksnk_legacy_rows) returns void language plpgsql as $$
declare u text:=coalesce(cx_source_unit(r.data),'unknown');
begin
 delete from cx_work_people w where w.source_id=r.id and (w.unit<>u or not exists
 (select from cx_roles(r.sheet_name,r.data) x where (x.role,x.token,x.match_code)=(w.role,w.token,w.match_code)));
 insert into cx_work_people(source_id,unit,role,token,match_code,staff_code)
 select r.id,u,x.role,x.token,x.match_code,
 (select case when count(*)=1 and min(s.copies)=1 then nullif(min(s.code),'') end from cx_staff_catalog s
 where s.unit=u and (case when x.match_code then s.code else cx_key(s.name) end)=x.token)
 from cx_roles(r.sheet_name,r.data) x where x.token<>''
 on conflict(source_id,role,token,match_code) do update set staff_code=excluded.staff_code where cx_work_people.staff_code is null;
end $$;
create or replace function cx_refresh_links() returns void language plpgsql as $$
begin
 -- Source names and departments are authoritative for explicitly linked accounts.
 update cx_people p set name=s.name,department=s.department from cx_staff_catalog s
 where p.unit=s.unit and p.staff_code=s.code and s.copies=1 and s.name<>'' and (p.name,p.department) is distinct from (s.name,s.department);
 -- Require uniqueness on both sides, including directory rows with missing codes.
 with candidates as (
 select p.id,s.code,s.department,s.name from cx_people p join cx_staff_catalog s
 on s.unit=p.unit and cx_key(s.name)=cx_key(p.name)
 where p.staff_code is null and not p.admin and s.copies=1 and s.code<>'' and s.name<>''
 and (select count(*) from cx_staff_catalog t where t.unit=s.unit and cx_key(t.name)=cx_key(s.name))=1
 and (select count(*) from cx_people q where q.unit=p.unit and cx_key(q.name)=cx_key(p.name))=1
 and not exists(select from cx_people q where q.unit=s.unit and q.staff_code=s.code))
 update cx_people p set staff_code=c.code,department=c.department,name=c.name from candidates c where p.id=c.id and p.staff_code is null;
 update cx_work_people w set staff_code=(
 select case when count(*)=1 and min(s.copies)=1 then nullif(min(s.code),'') end from cx_staff_catalog s
 where s.unit=w.unit and (case when w.match_code then s.code else cx_key(s.name) end)=w.token)
 where w.staff_code is null;
end $$;
create or replace function cx_work_changed() returns trigger language plpgsql as $$
begin perform cx_index_work(new);return new;end $$;
drop trigger if exists cx_work_changed on ksnk_legacy_rows;
create trigger cx_work_changed after insert or update on ksnk_legacy_rows for each row
 when(new.sheet_name in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU')) execute function cx_work_changed();
create or replace function cx_catalog_changed() returns trigger language plpgsql as $$
begin
 -- Import batches may temporarily contain just one of several homonyms.
 -- Resolve name-only candidates using the administrator's completed directory.
 update cx_people p set name=s.name,department=s.department from cx_staff_catalog s
 where s.source_id=new.id and s.copies=1 and s.name<>'' and p.unit=s.unit and p.staff_code=s.code and (p.name,p.department) is distinct from (s.name,s.department);
 return new;
end $$;
drop trigger if exists cx_catalog_changed on ksnk_legacy_rows;
create trigger cx_catalog_changed after insert or update on ksnk_legacy_rows for each row when(new.sheet_name='DM_NHANVIEN') execute function cx_catalog_changed();
create or replace function cx_check_link() returns trigger language plpgsql as $$
declare s record;
begin
 if new.staff_code is null then return new;end if;
 if tg_op='UPDATE' and old.staff_code is not null and (old.unit,old.staff_code) is distinct from (new.unit,new.staff_code) then raise exception 'Liên kết nhân viên đã được thiết lập';end if;
 select * into s from cx_staff_catalog where unit=new.unit and code=new.staff_code and copies=1 and name<>'';
 if not found then raise exception 'Mã nhân viên thiếu hoặc bị trùng';end if;
 new.name:=s.name;new.department:=s.department;return new;
end $$;
drop trigger if exists cx_check_link on cx_people;
create trigger cx_check_link before insert or update of staff_code,name,unit on cx_people for each row execute function cx_check_link();
select cx_index_work(r) from ksnk_legacy_rows r where r.sheet_name in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU');
select cx_refresh_links();
create or replace function cx_history(who uuid,k text,scope text,skip_rows int) returns table(title text,ref text,day text,status text,details text,roles text) language sql stable as $$
 select coalesce(r.data->>'Tiêu đề công việc',r.data->>'Tiêu đề',r.data->>'TIÊU ĐỀ NHẮC VIỆC',r.data->>'Tiêu đề nhắc việc',''),
 coalesce(r.data->>'ID',r.data->>'MÃ NHẮC VIỆC',r.legacy_id),coalesce(r.data->>'Ngày kết thúc',r.data->>'NGÀY NHẮC',r.data->>'Ngày nhắc',''),
 coalesce(r.data->>'Trạng thái NV',r.data->>'TRẠNG THÁI',r.data->>'Trạng thái',''),
 coalesce(r.data->>'Nội dung / Mô tả',r.data->>'NỘI DUNG / GHI CHÚ',r.data->>'Nội dung',''),
 (select string_agg(w.role||' · '||coalesce(s.name,w.token),'; ' order by w.role,w.token) from cx_work_people w
 left join cx_staff_catalog s on s.unit=w.unit and s.code=w.staff_code and s.copies=1 where w.source_id=r.id)
 from ksnk_legacy_rows r join cx_people p on p.id=who and p.active
 where r.sheet_name=case k when 'task' then 'GIAO VIỆC' when 'reminder' then 'NHAC_VIEC_GHI_CHU' end
 and (scope='all' or scope=cx_source_unit(r.data))
 and (p.admin or exists(select from cx_work_people w join cx_staff_catalog s on s.unit=w.unit and s.code=w.staff_code and s.copies=1
 where w.source_id=r.id and w.unit=p.unit and w.staff_code=p.staff_code))
 order by r.row_no desc limit 80 offset greatest(skip_rows,0)
$$;
revoke all on cx_work_people,cx_staff_catalog from public,anon,authenticated;
grant select on cx_staff_catalog to service_role;
grant all on cx_work_people to service_role;
do $$ declare f regprocedure;
begin for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in ('cx_key','cx_source_unit','cx_roles','cx_index_work','cx_refresh_links','cx_work_changed','cx_catalog_changed','cx_check_link','cx_history')
loop execute format('revoke all on function %s from public,anon,authenticated',f);execute format('grant execute on function %s to service_role',f);end loop;end $$;
alter table cx_work_people add column if not exists confirmed boolean not null default false;
create or replace function cx_confirm_role(src bigint,role_name text,raw_token text,by_code boolean,employee bigint)
returns boolean language plpgsql as $$
begin
 update cx_work_people w set staff_code=s.code,confirmed=true from cx_staff_catalog s
 where w.source_id=src and w.role=role_name and w.token=raw_token and w.match_code=by_code
 and w.staff_code is null and s.source_id=employee and w.unit=s.unit and s.code<>'' and s.copies=1;
 return found;
end $$;
revoke all on function cx_confirm_role(bigint,text,text,boolean,bigint) from public,anon,authenticated;
grant execute on function cx_confirm_role(bigint,text,text,boolean,bigint) to service_role;
-- Bảng công việc chung cho sổ Ngoại khoa và CONNECT.
alter table cx_people add column if not exists pending_login boolean not null default false;
alter table cx_threads add column if not exists source_row bigint;
alter table cx_threads add column if not exists legacy_id_is_connect boolean not null default false;
create unique index if not exists cx_threads_source_row on cx_threads(source_row);
alter table cx_threads alter column owner_id drop not null;

create or replace function cx_prepare_staff() returns void language sql as $$
 insert into cx_people(name,unit,username,staff_code,department,active,credential,pending_login)
 select s.name,s.unit,'~'||gen_random_uuid(),s.code,s.department,false,'!',true
 from cx_staff_catalog s where s.unit is not null and s.copies=1 and s.code<>'' and s.name<>''
 on conflict(unit,staff_code) where staff_code is not null do nothing
$$;
select cx_prepare_staff();

create or replace function cx_work_date(v text) returns date language plpgsql immutable as $$
begin
 if v ~ '^\d{4}-\d{2}-\d{2}' then return left(v,10)::date;end if;
 if v ~ '^\d{1,2}/\d{1,2}/\d{4}$' then return to_date(v,'DD/MM/YYYY');end if;
 return null;
exception when datetime_field_overflow or invalid_datetime_format then return null;
end $$;

create or replace function cx_import_work(r ksnk_legacy_rows) returns void language plpgsql as $$
declare
 task boolean:=r.sheet_name='GIAO VIỆC';
 unit_name text:=cx_source_unit(r.data);
 sender uuid; recipients uuid[]; raw_status text;
begin
 if r.sheet_name not in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') then return;end if;
 select (array_agg(p.id) filter(where w.role='Người giao'))[1],
 coalesce(array_agg(distinct p.id) filter(where w.role<>'Người giao'),'{}'::uuid[])
 into sender,recipients from cx_work_people w join cx_staff_catalog s
 on s.unit=w.unit and s.code=w.staff_code and s.copies=1
 join cx_people p on p.unit=s.unit and p.staff_code=s.code where w.source_id=r.id;
 raw_status:=upper(trim(coalesce(r.data->>'Trạng thái NV',r.data->>'TRẠNG THÁI',r.data->>'Trạng thái','')));
 insert into cx_threads(id,source_row,kind,title,owner_id,performers,observers,units,due,note,status,updated)
 values(gen_random_uuid(),r.id,case when task then 'task' else 'reminder' end,
 coalesce(r.data->>'Tiêu đề công việc',r.data->>'TIÊU ĐỀ NHẮC VIỆC',r.data->>'Tiêu đề',r.legacy_id,''),
 sender,recipients,'{}',array_remove(array[unit_name],null),
 cx_work_date(coalesce(r.data->>'Ngày kết thúc',r.data->>'NGÀY NHẮC',r.data->>'Ngày nhắc')),
 coalesce(r.data->>'Nội dung / Mô tả',r.data->>'NỘI DUNG / GHI CHÚ',r.data->>'Nội dung',''),
 case when raw_status in ('HOÀN THÀNH','ĐÃ HOÀN THÀNH','ĐÃ XONG','HOÀN TẤT') then 'Hoàn thành'
 when raw_status in ('ĐANG LÀM','ĐANG THỰC HIỆN') then 'Đang thực hiện'
 when raw_status='ĐÃ NHẬN' then 'Đã nhận' else 'Mới' end,r.imported_at)
 on conflict(source_row) do update set title=excluded.title,owner_id=excluded.owner_id,performers=excluded.performers,
 units=excluded.units,due=excluded.due,note=excluded.note,status=excluded.status;
end $$;

create or replace function cx_export_work() returns trigger language plpgsql as $$
declare sheet text; ref text:='CX-'||new.id; payload jsonb; employee_names text; creator text; src bigint;
begin
 if new.kind='chat' or new.source_row is not null or not ('general'=any(new.units)) then return null;end if;
 sheet:=case new.kind when 'task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end;
 perform pg_advisory_xact_lock(hashtext(sheet));
 select name into creator from cx_people where id=new.owner_id;
 select string_agg(p.name,', ' order by u.n) into employee_names
 from unnest(new.performers) with ordinality u(id,n) join cx_people p on p.id=u.id;
 if new.kind='task' then
 payload:=jsonb_build_object('ID',ref,'Tiêu đề công việc',new.title,'Người giao việc',creator,'Người thực hiện',employee_names,
 'Ngày bắt đầu',(now() at time zone 'Asia/Ho_Chi_Minh')::date,'Ngày kết thúc',new.due,'Nội dung / Mô tả',new.note,'Trạng thái NV','CHƯA BẮT ĐẦU');
 else
 payload:=jsonb_build_object('MÃ NHẮC VIỆC',ref,'TIÊU ĐỀ NHẮC VIỆC',new.title,'NGƯỜI LIÊN QUAN',employee_names,
 'NGÀY TẠO',(now() at time zone 'Asia/Ho_Chi_Minh')::date,'NGÀY NHẮC',new.due,'NỘI DUNG / GHI CHÚ',new.note,'TRẠNG THÁI','CHƯA THỰC HIỆN');
 end if;
 insert into ksnk_legacy_rows(sheet_name,row_no,legacy_id,data)
 select sheet,coalesce(max(row_no),0)+1,ref,payload from ksnk_legacy_rows where sheet_name=sheet returning id into src;
 update cx_threads set source_row=src,legacy_id_is_connect=true where id=new.id;
 return null;
end $$;
create or replace function cx_refresh_native(r ksnk_legacy_rows, prior ksnk_legacy_rows) returns void language plpgsql as $$
declare before_row cx_threads; changed_people boolean; changed_sender boolean; recipients uuid[];
begin
 select * into before_row from cx_threads where source_row=r.id;
 changed_people:=coalesce(r.data->>'Người thực hiện',r.data->>'NGƯỜI LIÊN QUAN','') is distinct from coalesce(prior.data->>'Người thực hiện',prior.data->>'NGƯỜI LIÊN QUAN','');
 changed_sender:=r.data->>'Người giao việc' is distinct from prior.data->>'Người giao việc';
 perform cx_import_work(r);
 if changed_people then
 select coalesce(array_agg(distinct p.id),'{}') into recipients from regexp_split_to_table(coalesce(r.data->>'Người thực hiện',r.data->>'NGƯỜI LIÊN QUAN',''),'[,;|]+') token
 join cx_staff_catalog s on s.unit=cx_source_unit(r.data) and cx_key(s.name)=cx_key(token) and s.copies=1
 join cx_people p on p.unit=s.unit and p.staff_code=s.code where (select count(*) from cx_staff_catalog z where z.unit=s.unit and cx_key(z.name)=cx_key(token))=1;
 end if;
 update cx_threads set units=before_row.units,owner_id=case when changed_sender then owner_id else before_row.owner_id end,
 performers=case when changed_people then recipients else before_row.performers end where id=before_row.id;
end $$;
drop trigger if exists cx_export_work on cx_threads;
create trigger cx_export_work after insert on cx_threads for each row execute function cx_export_work();
revoke all on function cx_export_work(),cx_refresh_native(ksnk_legacy_rows,ksnk_legacy_rows) from public,anon,authenticated;
grant execute on function cx_export_work(),cx_refresh_native(ksnk_legacy_rows,ksnk_legacy_rows) to service_role;

alter table cx_messages alter column sender drop not null;
create or replace function cx_source_changed() returns trigger language plpgsql as $$
begin
 if tg_op='DELETE' then
 -- Keep message history inaccessible after the source is removed.
 update cx_threads set owner_id=null,performers='{}',observers='{}',units='{}' where source_row=old.id;
 elsif new.sheet_name in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') and pg_trigger_depth()>1 then
 -- A CONNECT transaction has already written the same fields to both sides.
 return null;
 elsif new.sheet_name='DM_NHANVIEN' then
 perform cx_prepare_staff();
 elsif new.sheet_name in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') then
 if tg_op='UPDATE' and exists(select from cx_threads where source_row=new.id and legacy_id_is_connect) then
 perform cx_refresh_native(new,old);
 else perform cx_import_work(new);end if;
 if tg_op='INSERT' or new.data is distinct from old.data then
 perform cx_append(t.id,null,case when tg_op='UPDATE' then 'Phiếu đã được cập nhật trong hệ thống Ngoại khoa.'
 when t.kind='task' then 'Có giao việc mới từ hệ thống Ngoại khoa.' else 'Có nhắc việc mới từ hệ thống Ngoại khoa.' end,
 '[]',gen_random_uuid()) from cx_threads t where t.source_row=new.id;
 end if;
 end if;
 return null;
end $$;
-- Runs after cx_work_changed has indexed source roles.
drop trigger if exists zz_cx_source on ksnk_legacy_rows;
create trigger zz_cx_source after insert or update or delete on ksnk_legacy_rows for each row execute function cx_source_changed();
select cx_import_work(r) from ksnk_legacy_rows r where not exists(select from cx_threads x where x.source_row=r.id and x.legacy_id_is_connect) and r.sheet_name in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU');
create or replace function cx_write_source() returns trigger language plpgsql as $$
declare t boolean:=new.kind='task'; patch jsonb:='{}'; evaluation text;
begin
 if pg_trigger_depth()>1 or new.source_row is null then return null;end if;
 if old.title is distinct from new.title then patch:=patch||jsonb_build_object(case when t then 'Tiêu đề công việc' else 'TIÊU ĐỀ NHẮC VIỆC' end,new.title);end if;
 if old.note is distinct from new.note then patch:=patch||jsonb_build_object(case when t then 'Nội dung / Mô tả' else 'NỘI DUNG / GHI CHÚ' end,new.note);end if;
 if old.due is distinct from new.due then patch:=patch||jsonb_build_object(case when t then 'Ngày kết thúc' else 'NGÀY NHẮC' end,new.due);end if;
 if old.status is distinct from new.status then
 if t and new.status='Hoàn thành' then
 select upper(trim(coalesce(nullif(data->>'Đánh giá quản lý hiện tại',''),data->>'Đánh giá quản lý',''))) into evaluation from ksnk_legacy_rows where id=new.source_row;
 if evaluation not in ('XUẤT SẮC','TỐT','KHÁ','TRUNG BÌNH','CHƯA ĐẠT','CHƯA ĐẠT_LÀM LẠI','CHƯA ĐẠT – LÀM LẠI','KÉM') then raise exception 'Cần đánh giá của quản lý trước khi hoàn thành';end if;
 end if;
 patch:=patch||jsonb_build_object(case when t then 'Trạng thái NV' else 'TRẠNG THÁI' end,
 case new.status when 'Hoàn thành' then case when t then 'ĐÃ HOÀN THÀNH' else 'ĐÃ XONG' end when 'Mới' then case when t then 'CHƯA BẮT ĐẦU' else 'CHƯA THỰC HIỆN' end else upper(new.status) end);
 end if;
 if patch<>'{}'::jsonb then update ksnk_legacy_rows set data=data||patch where id=new.source_row;end if;
 return null;
end $$;
drop trigger if exists cx_write_source on cx_threads;
create trigger cx_write_source after update of title,note,due,status on cx_threads for each row execute function cx_write_source();
do $$ declare f regprocedure;begin for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in ('cx_source_changed','cx_import_work','cx_work_date','cx_prepare_staff','cx_write_source')
loop execute format('revoke all on function %s from public,anon,authenticated',f);execute format('grant execute on function %s to service_role',f);end loop;end $$;

create or replace function cx_board(who uuid,scope text,screen text,skip_rows int default 0)
returns table(item jsonb,unread bigint) language sql stable as $$
 select to_jsonb(t),case when who=t.owner_id or who=any(t.performers||t.observers) then
 (select count(*) from cx_messages m where m.thread=t.id and m.seq>coalesce(r.seq,0) and m.sender is distinct from who) else 0 end
 from cx_threads t join cx_people a on a.id=who and a.active
 left join cx_reads r on r.thread=t.id and r.person=who
 where cardinality(t.units)>0 and (a.unit='company' or a.unit=any(t.units))
 and (scope='all' or scope=any(t.units))
 and ((a.admin and t.kind<>'chat') or who=t.owner_id or who=any(t.performers||t.observers))
 and (screen='all' or t.kind=screen)
 order by t.updated desc,t.id limit 80 offset greatest(skip_rows,0)
$$;

-- A manual role confirmation must take effect in the same conversation.
create or replace function cx_role_resolved() returns trigger language plpgsql as $$
declare r ksnk_legacy_rows;
begin
 if pg_trigger_depth()=1 and not exists(select from cx_threads where source_row=new.source_id and legacy_id_is_connect) then
 select * into r from ksnk_legacy_rows where id=new.source_id;
 if found then perform cx_import_work(r);end if;
 end if;
 return null;
end $$;
drop trigger if exists cx_role_resolved on cx_work_people;
create trigger cx_role_resolved after update of staff_code on cx_work_people for each row when(old.staff_code is distinct from new.staff_code) execute function cx_role_resolved();
revoke all on function cx_role_resolved() from public,anon,authenticated;
grant execute on function cx_role_resolved() to service_role;

create or replace function cx_badges(who uuid,scope text) returns table(kind text,unread bigint)
language sql stable as $$
 select t.kind,count(*) from cx_threads t join cx_people a on a.id=who and a.active
 left join cx_reads r on r.person=who and r.thread=t.id
 join cx_messages m on m.thread=t.id and m.seq>coalesce(r.seq,0) and m.sender is distinct from who
 where (a.unit='company' or a.unit=any(t.units)) and (scope='all' or scope=any(t.units))
 and (who=t.owner_id or who=any(t.performers||t.observers)) group by t.kind
$$;

-- Announce outstanding records once on installation, preserving prior reads.
select cx_append(t.id,null,'Đã đồng bộ phiếu đang theo dõi từ hệ thống Ngoại khoa.','[]',t.id)
from cx_threads t where t.source_row is not null and not t.legacy_id_is_connect and t.status<>'Hoàn thành'
and cardinality(t.units)>0 and t.seq=0;
-- Nâng cấp từ bản đã có cong_viec_chung.sql.
update cx_people set unit='general',name=case when name='Quản trị Tổng công ty' then 'Quản trị Bệnh viện Ngoại khoa' else name end,version=gen_random_uuid()
where username='admin' and admin and unit='company' and staff_code is null;

create or replace view nk_legacy_rows with (security_invoker=true) as
 select * from ksnk_legacy_rows where sheet_name not in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU','DM_NHANVIEN') or cx_source_unit(data)='general'
 with local check option;
revoke all on nk_legacy_rows from public,anon,authenticated;
grant all on nk_legacy_rows to service_role;

create or replace function cx_notification(who uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('id',t.id,'kind',t.kind,'title',t.title,'body',left(coalesce(nullif(m.body,''),'Ảnh / tài liệu'),180),'seq',m.seq)
 from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general'
 join cx_messages m on m.thread=t.id left join cx_reads r on r.thread=t.id and r.person=who
 where t.units=array['general'] and (who=t.owner_id or who=any(t.performers||t.observers))
 and m.seq>coalesce(r.seq,0) and m.sender is distinct from who
 order by m.sent desc,t.id,m.seq desc limit 1
$$;
revoke all on function cx_notification(uuid) from public,anon,authenticated;
grant execute on function cx_notification(uuid) to service_role;

create or replace function cx_board(who uuid,scope text,screen text,skip_rows int default 0)
returns table(item jsonb,unread bigint) language sql stable as $$
 select to_jsonb(t)||jsonb_build_object('latest_message',case when who=t.owner_id or who=any(t.performers||t.observers) then
 (select left(coalesce(nullif(m.body,''),'Ảnh / tài liệu'),180) from cx_messages m where m.thread=t.id order by m.seq desc limit 1) end),case when who=t.owner_id or who=any(t.performers||t.observers) then
 (select count(*) from cx_messages m where m.thread=t.id and m.seq>coalesce(r.seq,0) and m.sender is distinct from who) else 0 end
 from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general' and t.units=array['general']
 left join cx_reads r on r.thread=t.id and r.person=who
 where cardinality(t.units)>0 and (a.unit='company' or a.unit=any(t.units))
 and (scope='all' or scope=any(t.units))
 and (((a.admin or a.legacy_operator) and t.kind<>'chat') or who=t.owner_id or who=any(t.performers||t.observers))
 and (screen='all' or t.kind=screen)
 order by t.updated desc,t.id limit 80 offset greatest(skip_rows,0)
$$;

create or replace function cx_badges(who uuid,scope text) returns table(kind text,unread bigint)
language sql stable as $$
 select t.kind,count(*) from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general' and t.units=array['general']
 left join cx_reads r on r.person=who and r.thread=t.id
 join cx_messages m on m.thread=t.id and m.seq>coalesce(r.seq,0) and m.sender is distinct from who
 where (a.unit='company' or a.unit=any(t.units)) and (scope='all' or scope=any(t.units))
 and (who=t.owner_id or who=any(t.performers||t.observers)) group by t.kind
$$;

create or replace function cx_due(who uuid,scope text) returns table(kind text,quantity bigint)
language sql stable as $$
 select t.kind,count(*) from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general' and t.units=array['general']
 where (a.unit='company' or a.unit=any(t.units)) and (scope='all' or scope=any(t.units))
 and who=any(t.performers) and t.kind<>'chat' and t.status<>'Hoàn thành'
 and t.due<=(now() at time zone 'Asia/Ho_Chi_Minh')::date group by t.kind
$$;

-- Protect an existing other-unit row against an import that reuses its row number.
create or replace function nk_keep_source_unit() returns trigger language plpgsql as $$
begin
 if old.sheet_name in ('DM_NHANVIEN','GIAO VIỆC','NHAC_VIEC_GHI_CHU') and
 cx_source_unit(old.data) is distinct from 'general' and cx_source_unit(new.data)='general' then
 raise exception 'Số dòng đã thuộc hồ sơ đơn vị khác';
 end if;
 return new;
end $$;
drop trigger if exists nk_keep_source_unit on ksnk_legacy_rows;
create trigger nk_keep_source_unit before update on ksnk_legacy_rows for each row execute function nk_keep_source_unit();
revoke all on function nk_keep_source_unit() from public,anon,authenticated;
grant execute on function nk_keep_source_unit() to service_role;
create or replace function nk_work_alerts(who uuid, filter_kind text, skip_rows int) returns jsonb
language sql stable as $$
 with alerts as materialized (
 select t.id,t.kind,t.title,t.status,t.due,t.updated,t.performers,case when owner.admin and owner.staff_code is null then owner.username else owner.name end as sender,
 (now() at time zone 'Asia/Ho_Chi_Minh')::date as today,
 m.unread,m.preview,
 lower(coalesce(r.data->>'NHẮC HÀNG NGÀY',r.data->>'Nhắc hàng ngày','')) in ('có','true','1','x','yes') as daily
 from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general'
 left join cx_people owner on owner.id=t.owner_id
 left join ksnk_legacy_rows r on r.id=t.source_row and t.kind='reminder'
 left join cx_reads seen on seen.thread=t.id and seen.person=who
 cross join lateral (
 select count(*) as unread,(array_agg(left(coalesce(nullif(body,''),'Ảnh / tài liệu'),180) order by seq desc))[1] as preview
 from cx_messages where (t.owner_id=who or who=any(t.performers||t.observers)) and thread=t.id and seq>coalesce(seen.seq,0) and sender is distinct from who
 ) m
 where t.units=array['general'] and t.kind in ('task','reminder')
 and (a.admin or a.legacy_operator or t.owner_id=who or who=any(t.performers||t.observers))
 ), eligible as (
 select * from alerts where unread>0 or (status<>'Hoàn thành' and
 (due<=today or (daily and due is null)))
 ), selected as (
 select * from eligible where filter_kind='all' or kind=filter_kind
 order by (due=today) desc nulls last,(unread>0) desc,updated desc,id
 limit 40 offset greatest(skip_rows,0)
 )
 select jsonb_build_object(
 'task',(select count(*) from eligible where kind='task'),
 'reminder',(select count(*) from eligible where kind='reminder'),
 'items',coalesce((select jsonb_agg(jsonb_build_object(
 'id',s.id,'kind',s.kind,'title',s.title,'status',s.status,'due',s.due,'sender',s.sender,
 'performers',(select string_agg(p.name,', ' order by u.ord) from unnest(s.performers) with ordinality u(id,ord) join cx_people p on p.id=u.id),
 'unread',s.unread,'preview',s.preview,'today',s.today,'daily',s.daily)
 order by (s.due=s.today) desc nulls last,(s.unread>0) desc,s.updated desc,s.id) from selected s),'[]'::jsonb))
$$;
revoke all on function nk_work_alerts(uuid,text,int) from public,anon,authenticated;
grant execute on function nk_work_alerts(uuid,text,int) to service_role;
alter table cx_threads add column if not exists source_creator_id uuid references cx_people(id);
create or replace function nk_keep_work_creator() returns trigger language plpgsql as $$
begin
 if new.source_creator_id is not null and cardinality(new.units)>0 then new.owner_id:=new.source_creator_id;end if;
 return new;
end $$;
drop trigger if exists nk_keep_work_creator on cx_threads;
create trigger nk_keep_work_creator before update of owner_id,source_creator_id on cx_threads
 for each row execute function nk_keep_work_creator();

create or replace function nk_create_work(sheet text, fields jsonb, who uuid) returns integer language plpgsql as $$
declare creator text; author_key text; src bigint; n integer;
begin
 if sheet not in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') then raise exception 'Loại phiếu không hợp lệ';end if;
 select case when admin and staff_code is null then username else name end into strict creator
 from cx_people where id=who and active and unit='general' and (admin or legacy_operator);
 author_key:=case sheet when 'GIAO VIỆC' then 'Người giao việc' else 'NGƯỜI NHẮC' end;
 perform pg_advisory_xact_lock(hashtext(sheet));
 select coalesce(max(row_no),0)+1 into n from ksnk_legacy_rows where sheet_name=sheet;
 insert into nk_legacy_rows(sheet_name,row_no,legacy_id,data)
 values(sheet,n,coalesce(fields->>'ID',fields->>'MÃ NHẮC VIỆC',sheet||':'||n),fields||jsonb_build_object(author_key,creator))
 returning id into src;
 update cx_threads set source_creator_id=who where source_row=src;
 if not found then raise exception 'Không liên kết được người tạo với cuộc trao đổi';end if;
 return n;
end $$;
revoke all on function nk_keep_work_creator(),nk_create_work(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function nk_keep_work_creator(),nk_create_work(text,jsonb,uuid) to service_role;


create or replace function nk_receive_work(t uuid,who uuid) returns boolean language plpgsql as $$
begin
 perform 1 from cx_threads where id=t and kind in ('task','reminder') and units=array['general'] and who=any(performers) for update;
 if not found then return false; end if;
 perform cx_append(t,who,'Đã xác nhận nhận việc.','[]'::jsonb,who,null);
 return true;
end $$;
revoke all on function nk_receive_work(uuid,uuid) from public,anon,authenticated;
grant execute on function nk_receive_work(uuid,uuid) to service_role;

alter table cx_people add column if not exists work_role_reviewed boolean not null default false,
 add column if not exists team_department text,
 add column if not exists team_lead boolean not null default false,
 add column if not exists work_view boolean not null default true,
 add column if not exists work_edit boolean not null default true;

create or replace function nk_work_scope(a cx_people,t cx_threads) returns boolean language sql stable as $$
 select a.active and a.unit='general' and t.units=array['general'] and
 case when t.kind='chat' then a.id=t.owner_id or a.id=any(t.performers||t.observers)
 else (a.admin or a.work_view) and (a.admin or a.legacy_operator or (not a.team_lead and (a.id=t.owner_id or a.id=any(t.performers||t.observers)))
 or (a.team_lead and nullif(trim(coalesce(nullif(a.team_department,''),a.department)),'') is not null and
 case when nullif(trim(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận')),'') is not null
 then cx_key(coalesce(nullif(a.team_department,''),a.department))=cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận'))
 else cardinality(t.performers)>0 and not exists(select from unnest(t.performers) u(id) left join cx_people p on p.id=u.id
 where cx_key(p.department) is distinct from cx_key(coalesce(nullif(a.team_department,''),a.department)) or p.unit is distinct from a.unit) end)) end
 from (select 1) dummy left join ksnk_legacy_rows r on r.id=t.source_row
$$;

create or replace function nk_check_work(who uuid,work_id uuid) returns boolean language sql stable as $$
 select coalesce((select nk_work_scope(a,t) from cx_people a,cx_threads t where a.id=who and t.id=work_id),false)
$$;

create table if not exists nk_personal_work_notes(
 thread uuid references cx_threads on delete cascade, person uuid references cx_people on delete cascade,
 note text not null, primary key(thread,person));
alter table nk_personal_work_notes enable row level security;
revoke all on nk_personal_work_notes from public,anon,authenticated;
grant select,insert,update,delete on nk_personal_work_notes to service_role;

create or replace function nk_save_detail(work_id uuid,who uuid,expected int,rid uuid,label text,details text,deadline date,personal text,opinion text) returns boolean language plpgsql as $$
declare t cx_threads; a cx_people; management boolean;
begin
 select * into t from cx_threads where id=work_id for update;
 select * into a from cx_people where id=who;
 if t.kind not in ('task','reminder') or not coalesce(nk_work_scope(a,t),false) or not (a.admin or a.work_edit) then return false;end if;
 if exists(select from cx_messages m where m.thread=work_id and m.sender=who and m.request_id=rid) then return true;end if;
 if t.seq<>expected then return false;end if;
 management:=a.admin or a.legacy_operator or (a.team_lead and coalesce(nk_work_scope(jsonb_populate_record(a,jsonb_build_object('id',null)),t),false));
 if management or t.owner_id=who then
 update cx_threads set title=label,note=details,due=deadline where id=work_id;
 end if;
 if management and opinion is not null then
 update ksnk_legacy_rows set data=data||jsonb_build_object('Ý kiến quản lý',opinion) where id=t.source_row;
 end if;
 insert into nk_personal_work_notes values(work_id,who,personal) on conflict(thread,person) do update set note=excluded.note;
 perform cx_append(work_id,who,'Đã cập nhật chi tiết phiếu','[]',rid);
 return true;
end $$;
revoke all on function nk_work_scope(cx_people,cx_threads),nk_check_work(uuid,uuid),nk_save_detail(uuid,uuid,int,uuid,text,text,date,text,text) from public,anon,authenticated;
grant execute on function nk_work_scope(cx_people,cx_threads),nk_check_work(uuid,uuid),nk_save_detail(uuid,uuid,int,uuid,text,text,date,text,text) to service_role;

create or replace function cx_board(who uuid,scope text,screen text,skip_rows int default 0)
returns table(item jsonb,unread bigint) language sql stable as $$
 select to_jsonb(t)||jsonb_build_object('latest_message',case when m.sent is not null then left(coalesce(nullif(m.body,''),'Ảnh / tài liệu'),180) end,
 'message_sender',m.sender,'message_time',m.sent,'mentioned',exists(select from cx_messages mention where mention.thread=t.id and mention.sender<>who and mention.seq>coalesce(r.seq,0) and who=any(t.performers||t.observers||array[t.owner_id]) and exists(select from regexp_split_to_table(lower(mention.body),'@') with ordinality part(v,n) where n>1 and left(v,length(a.name))=lower(a.name) and substring(v from length(a.name)+1 for 1) !~ '[[:alnum:]_]'))),
 (select count(*) from cx_messages u where u.thread=t.id and u.seq>coalesce(r.seq,0) and u.sender is distinct from who and who=any(t.performers||t.observers||array[t.owner_id]))
 from cx_threads t join cx_people a on a.id=who and nk_work_scope(a,t)
 left join cx_reads r on r.thread=t.id and r.person=who
 left join lateral (select body,sender,sent from cx_messages x where x.thread=t.id and (a.admin or a.work_role_reviewed or who=t.owner_id or who=any(t.performers||t.observers)) order by (who=any(t.performers||t.observers||array[t.owner_id]) and x.seq>coalesce(r.seq,0) and x.sender is distinct from who) desc nulls last,x.seq desc limit 1) m on true
 where (scope='all' or scope=any(t.units))
 and (screen='all' or t.kind=screen)
 order by t.updated desc,t.id limit 80 offset greatest(skip_rows,0)
$$;
create or replace function nk_work_alerts(who uuid, filter_kind text, skip_rows int) returns jsonb
language sql stable as $$
 with alerts as materialized (
 select t.id,t.kind,t.title,t.status,t.due,t.updated,t.performers,case when owner.admin and owner.staff_code is null then owner.username else owner.name end as sender,
 (now() at time zone 'Asia/Ho_Chi_Minh')::date as today,
 m.unread,m.preview,
 lower(coalesce(r.data->>'NHẮC HÀNG NGÀY',r.data->>'Nhắc hàng ngày','')) in ('có','true','1','x','yes') as daily
 from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general'
 left join cx_people owner on owner.id=t.owner_id
 left join ksnk_legacy_rows r on r.id=t.source_row and t.kind='reminder'
 left join cx_reads seen on seen.thread=t.id and seen.person=who
 cross join lateral (
 select count(*) as unread,(array_agg(left(coalesce(nullif(body,''),'Ảnh / tài liệu'),180) order by seq desc))[1] as preview
 from cx_messages where (t.owner_id=who or who=any(t.performers||t.observers)) and thread=t.id and seq>coalesce(seen.seq,0) and sender is distinct from who
 ) m
 where t.units=array['general'] and t.kind in ('task','reminder')
 and nk_work_scope(a,t)
 ), eligible as (
 select * from alerts where unread>0 or (status<>'Hoàn thành' and
 (due<=today or (daily and due is null)))
 ), selected as (
 select * from eligible where filter_kind='all' or kind=filter_kind
 order by (due=today) desc nulls last,(unread>0) desc,updated desc,id
 limit 40 offset greatest(skip_rows,0)
 )
 select jsonb_build_object(
 'task',(select count(*) from eligible where kind='task'),
 'reminder',(select count(*) from eligible where kind='reminder'),
 'items',coalesce((select jsonb_agg(jsonb_build_object(
 'id',s.id,'kind',s.kind,'title',s.title,'status',s.status,'due',s.due,'sender',s.sender,
 'performers',(select string_agg(p.name,', ' order by u.ord) from unnest(s.performers) with ordinality u(id,ord) join cx_people p on p.id=u.id),
 'unread',s.unread,'preview',s.preview,'today',s.today,'daily',s.daily)
 order by (s.due=s.today) desc nulls last,(s.unread>0) desc,s.updated desc,s.id) from selected s),'[]'::jsonb))
$$;
create or replace function cx_notification(who uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('id',t.id,'kind',t.kind,'title',t.title,'body',left(coalesce(nullif(m.body,''),'Ảnh / tài liệu'),180),'seq',m.seq)
 from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general'
 join cx_messages m on m.thread=t.id left join cx_reads r on r.thread=t.id and r.person=who
 where nk_work_scope(a,t) and t.units=array['general'] and (who=t.owner_id or who=any(t.performers||t.observers))
 and m.seq>coalesce(r.seq,0) and m.sender is distinct from who
 order by m.sent desc,t.id,m.seq desc limit 1
$$;
create or replace function cx_due(who uuid,scope text) returns table(kind text,quantity bigint)
language sql stable as $$
 select t.kind,count(*) from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general' and t.units=array['general']
 where nk_work_scope(a,t) and (a.unit='company' or a.unit=any(t.units)) and (scope='all' or scope=any(t.units))
 and who=any(t.performers) and t.kind<>'chat' and t.status<>'Hoàn thành'
 and t.due<=(now() at time zone 'Asia/Ho_Chi_Minh')::date group by t.kind
$$;
create or replace function cx_badges(who uuid,scope text) returns table(kind text,unread bigint)
language sql stable as $$
 select t.kind,count(*) from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general' and t.units=array['general']
 left join cx_reads r on r.person=who and r.thread=t.id
 join cx_messages m on m.thread=t.id and m.seq>coalesce(r.seq,0) and m.sender is distinct from who
 where nk_work_scope(a,t) and (a.unit='company' or a.unit=any(t.units)) and (scope='all' or scope=any(t.units))
 and (who=t.owner_id or who=any(t.performers||t.observers)) group by t.kind
$$;
create or replace function nk_team_records(who uuid,sheets text[],fields text[],start_at int) returns table(id bigint,sheet text,department text,fields_data jsonb)
language sql stable as $$
 select r.id,r.sheet_name,r.data->>'Bộ phận',coalesce((select jsonb_object_agg(k,v) from jsonb_each(r.data) as e(k,v) where k=any(fields)),'{}'::jsonb)
 from ksnk_legacy_rows r join cx_people a on a.id=who and a.active and a.unit='general' and a.work_view
 where r.sheet_name=any(sheets) and cx_source_unit(r.data)='general'
 and (a.legacy_operator or (a.team_lead and cx_key(coalesce(nullif(a.team_department,''),a.department))<>'' and cx_key(r.data->>'Bộ phận')=cx_key(coalesce(nullif(a.team_department,''),a.department))))
 order by r.id desc limit 50 offset greatest(start_at,0)
$$;
create or replace function nk_team_field(who uuid,row_id bigint,sheets text[],field_name text,previous text,new_value text) returns boolean language plpgsql as $$
begin
 update ksnk_legacy_rows r set data=r.data||jsonb_build_object(field_name,new_value)
 from cx_people a where a.id=who and a.active and a.unit='general' and a.work_view and a.work_edit
 and r.id=row_id and r.sheet_name=any(sheets) and cx_source_unit(r.data)='general' and (r.data->>field_name) is not distinct from previous
 and (a.legacy_operator or (a.team_lead and cx_key(coalesce(nullif(a.team_department,''),a.department))<>'' and cx_key(r.data->>'Bộ phận')=cx_key(coalesce(nullif(a.team_department,''),a.department))));
 return found;
end $$;
revoke all on function nk_team_records(uuid,text[],text[],int),nk_team_field(uuid,bigint,text[],text,text,text) from public,anon,authenticated;
grant execute on function nk_team_records(uuid,text[],text[],int),nk_team_field(uuid,bigint,text[],text,text,text) to service_role;

-- supabase/20261121_phe_duyet_tac_vu.sql

alter table cx_people add column if not exists can_approve_work boolean not null default false;
create table if not exists nk_work_events(
 id bigint generated always as identity primary key,thread uuid not null references cx_threads(id),
 sender uuid not null references cx_people(id),recipient uuid not null references cx_people(id),
 request_id uuid not null,kind text not null,body text not null default '',
 created_at timestamptz not null default now(),read_at timestamptz,handled_at timestamptz,
 unique(thread,request_id,recipient)
);
create index if not exists nk_work_event_recipient on nk_work_events(recipient,id desc);
alter table nk_work_events enable row level security;
revoke all on nk_work_events from public,anon,authenticated;
grant select,insert,update on nk_work_events to service_role;

create or replace function nk_work_decision(who uuid,work_id uuid,rid uuid,operation text,reviewer uuid,note text,expected text)
returns boolean language plpgsql set search_path=public as $$
declare t cx_threads;a cx_people;mgr cx_people;r ksnk_legacy_rows;d jsonb;history jsonb;
 state text;new_state text;target uuid;targets uuid[];event jsonb;assigned text;
begin
 select * into t from cx_threads where id=work_id and kind in ('task','reminder') for update;
 if not found then return false;end if;
 select * into a from cx_people where id=who and active and unit='general';
 if not found or not nk_work_scope(a,t) or not(a.admin or a.work_edit or (operation='request' and coalesce(t.owner_id=who,false))) then return false;end if;
 select * into r from ksnk_legacy_rows where id=t.source_row and sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end for update;
 if not found then return false;end if;
 d=r.data;
 state=coalesce(nullif(d->>'Trạng thái phê duyệt',''),case when t.kind='task' then 'CHƯA XIN Ý KIẾN' else 'KHÔNG YÊU CẦU' end);
 if exists(select from nk_work_events where thread=t.id and sender=a.id and request_id=rid) then return true; end if;
 if state is distinct from expected or length(note)>2000 or rid is null then return false;end if;
 assigned=d->>'Tài khoản duyệt';
 if operation='request' then
  if not (coalesce(who=t.owner_id,false) or coalesce(who=any(t.performers),false)) or state in ('CHỜ PHÊ DUYỆT','ĐÃ PHÊ DUYỆT') or nullif(trim(note),'') is null then return false;end if;
  select * into mgr from cx_people where id=reviewer and active and unit='general' and id<>who and (admin or (can_approve_work and work_edit and (team_lead or legacy_operator))) and nk_work_scope(cx_people,t);
  if not found then return false;end if;
  new_state='CHỜ PHÊ DUYỆT';targets=array[mgr.id];
  d=d||jsonb_build_object('Người xin duyệt ID',who,'Tài khoản duyệt',mgr.id,'Người quản lý phê duyệt',mgr.name,'Mã người quản lý',mgr.staff_code,'Nội dung xin phê duyệt',note,'Thời gian xin phê duyệt',now());
 else
  if who=t.owner_id or who=any(t.performers) and who::text=d->>'Người xin duyệt ID' then return false;end if;
  if (a.admin or (a.can_approve_work and (a.legacy_operator or (a.work_role_reviewed and a.team_lead)) and (assigned=a.id::text or (assigned is null and nullif(a.staff_code,'')=d->>'Mã người quản lý')))) is not true then return false;end if;
  if operation='reopen' then
   if state<>'ĐÃ PHÊ DUYỆT' or nullif(trim(note),'') is null then return false;end if;
   new_state='YÊU CẦU BỔ SUNG';
  else
   if state<>'CHỜ PHÊ DUYỆT' or operation not in ('approve','supplement','reject') then return false;end if;
   if operation<>'approve' and nullif(trim(note),'') is null then return false;end if;
   new_state=case operation when 'approve' then 'ĐÃ PHÊ DUYỆT' when 'supplement' then 'YÊU CẦU BỔ SUNG' else 'TỪ CHỐI' end;
  end if;
  targets=array_append(t.performers,t.owner_id);
  d=d||jsonb_build_object('Phản hồi quản lý',note,'Ngày phê duyệt',now());
 end if;
 history=coalesce(nullif(d->>'Lịch sử phê duyệt',''),'[]')::jsonb;
 if jsonb_typeof(history)<>'array' then raise exception 'Lịch sử phê duyệt không hợp lệ';end if;
 event=jsonb_build_object('action',operation,'status',new_state,'at',now(),'actor',a.id,'managerName',a.name,'opinion',note,'requestId',rid);
 perform set_config('ksnk.reopening',case when operation='reopen' then t.id::text else '' end,true);
 update ksnk_legacy_rows set data=d||jsonb_build_object('Trạng thái phê duyệt',new_state,'Lịch sử phê duyệt',(history||jsonb_build_array(event))::text) where id=r.id;
 foreach target in array targets loop
  if target is not null then insert into nk_work_events(thread,sender,recipient,request_id,kind,body) values(t.id,a.id,target,rid,new_state,left(note,180)) on conflict do nothing;end if;
 end loop;
 update nk_work_events set handled_at=coalesce(handled_at,now()),read_at=coalesce(read_at,now()) where thread=t.id and recipient=a.id and request_id<>rid and handled_at is null;
 return true;
end $$;
create or replace function nk_lock_approved_work() returns trigger language plpgsql set search_path=public as $$
begin
 if old.sheet_name in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') and old.data->>'Trạng thái phê duyệt'='ĐÃ PHÊ DUYỆT' then
  if tg_op='DELETE' then raise exception 'Hãy mở lại tác vụ đã phê duyệt trước khi hủy'; end if;
  if new.data is distinct from old.data and not exists(select from cx_threads where source_row=old.id and id::text=current_setting('ksnk.reopening',true)) then raise exception 'Hãy mở lại tác vụ đã phê duyệt trước khi sửa';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
drop trigger if exists nk_approved_work_guard on ksnk_legacy_rows;
create trigger nk_approved_work_guard before update or delete on ksnk_legacy_rows for each row execute function nk_lock_approved_work();
revoke all on function nk_work_decision(uuid,uuid,uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function nk_work_decision(uuid,uuid,uuid,text,uuid,text,text) to service_role;

create or replace function nk_my_work_events(who uuid)
returns table(id bigint,thread uuid,kind text,body text,created_at timestamptz,read_at timestamptz,handled_at timestamptz,cx_threads jsonb,cx_people jsonb,unread_total bigint)
language sql stable set search_path=public as $$
 select e.id,e.thread,e.kind,e.body,e.created_at,e.read_at,e.handled_at,
 jsonb_build_object('title',t.title,'kind',t.kind),jsonb_build_object('name',sender.name),
 count(*) filter(where e.read_at is null) over()
 from nk_work_events e join cx_threads t on t.id=e.thread join cx_people a on a.id=e.recipient
 join cx_people sender on sender.id=e.sender
 where e.recipient=who and a.active and nk_work_scope(a,t) and e.handled_at is null
 order by e.id desc limit 40
$$;
revoke all on function nk_my_work_events(uuid) from public,anon,authenticated;
grant execute on function nk_my_work_events(uuid) to service_role;



-- supabase/20261121_phieu_giam_sat.sql

create table if not exists nk_checklist_versions(
 id bigint generated always as identity primary key, form_id text not null,
 actor_id uuid not null references cx_people(id), request_id uuid not null,
 header jsonb not null,details jsonb not null,previous_header jsonb,previous_details jsonb,
 created_at timestamptz not null default now(),unique(actor_id,request_id)
);
alter table nk_checklist_versions enable row level security;
revoke all on nk_checklist_versions from public,anon,authenticated;
grant select,insert on nk_checklist_versions to service_role;
create index if not exists nk_checklist_versions_form on nk_checklist_versions(form_id,id desc);
create or replace function nk_save_checklist(who uuid,rid uuid,header jsonb,marks jsonb,existing_row int,expected_header jsonb)
returns jsonb language plpgsql set search_path=public as $$
declare a cx_people; prev ksnk_legacy_rows; prevmarks jsonb; oldmark ksnk_legacy_rows;
 field jsonb; final_header jsonb; form_id text; next_no int; row_num int; result jsonb; known int[];
begin
 select * into a from cx_people where id=who and active and unit='general';
 if not found or not(a.admin or (a.legacy_operator or a.team_lead) and a.work_edit and a.work_view) then raise exception 'Thiếu quyền chấm phiếu';end if;
 if rid is null or jsonb_typeof(marks)<>'array' or jsonb_array_length(marks)=0 then raise exception 'Phiếu rỗng';end if;
 if not(a.admin or a.legacy_operator) then
  if nullif(trim(coalesce(nullif(a.team_department,''),a.department)),'') is null or cx_key(coalesce(nullif(a.team_department,''),a.department)) is distinct from cx_key(header->>'Bộ phận')
  or not exists(select from ksnk_legacy_rows where sheet_name='DM_NHANVIEN' and cx_source_unit(data)='general' and nullif(data->>'Mã NV','')=header->>'Mã NV' and cx_key(data->>'Bộ phận')=cx_key(header->>'Bộ phận')) then raise exception 'Ngoài phạm vi bộ phận';end if;
 end if;
 perform pg_advisory_xact_lock(115,211126);
 select jsonb_build_object('id',v.form_id,'row_no',(v.header->>'row_no')::int) into result from nk_checklist_versions v where v.actor_id=who and v.request_id=rid;
 if found then return result;end if;
 if coalesce(existing_row,0)>0 then
  select * into prev from ksnk_legacy_rows where sheet_name='PHIEU_GIAMSAT' and row_no=existing_row and cx_source_unit(data)='general' for update;
  if not found or prev.data is distinct from expected_header then raise exception 'Phiếu vừa thay đổi. Tải lại trước khi lưu';end if;
  if not(a.admin or a.legacy_operator) and cx_key(prev.data->>'Bộ phận') is distinct from cx_key(header->>'Bộ phận') then raise exception 'Ngoài phạm vi bộ phận';end if;
  form_id=coalesce(nullif(prev.data->>'Mã phiếu',''),prev.data->>'ID');row_num=prev.row_no;
  if nullif(form_id,'') is null then raise exception 'Thiếu mã phiếu gốc';end if;
  select coalesce(jsonb_agg(to_jsonb(d) order by d.row_no),'[]'),array_agg(d.row_no order by d.row_no) into prevmarks,known
  from ksnk_legacy_rows d where d.sheet_name='CT_PHIEU_GIAMSAT' and cx_source_unit(d.data)='general' and coalesce(nullif(d.data->>'Mã phiếu',''),nullif(d.data->>'Mã phiếu giám sát',''),nullif(d.data->>'Form ID',''),d.legacy_id)=form_id;
  if coalesce(known,'{}'::int[]) is distinct from array(select (v->>'row_no')::int from jsonb_array_elements(marks) v order by (v->>'row_no')::int) then raise exception 'Danh sách lượt chấm đã thay đổi';end if;
 else
  form_id='PGS-'||rid::text;
  select coalesce(max(row_no),0)+1 into row_num from ksnk_legacy_rows where sheet_name='PHIEU_GIAMSAT';
 end if;
 final_header=coalesce(prev.data,'{}')||header||jsonb_build_object('Mã phiếu',form_id,'Thời gian lưu',now(),'Phiên bản phiếu',rid);
 if prev.id is null then insert into ksnk_legacy_rows(sheet_name,row_no,legacy_id,data) values('PHIEU_GIAMSAT',row_num,form_id,final_header);
 else update ksnk_legacy_rows set data=final_header where id=prev.id;end if;
 select coalesce(max(row_no),0)+1 into next_no from ksnk_legacy_rows where sheet_name='CT_PHIEU_GIAMSAT';
 for field in select * from jsonb_array_elements(marks) loop
  if (field->>'Kết quả') is null then raise exception 'Thiếu kết quả';end if;
  if prev.id is null then insert into ksnk_legacy_rows(sheet_name,row_no,legacy_id,data) values('CT_PHIEU_GIAMSAT',next_no,form_id,(field-'row_no')||jsonb_build_object('Mã phiếu',form_id));next_no=next_no+1;
  else update ksnk_legacy_rows set data=data||(field-'row_no')||jsonb_build_object('Mã phiếu',form_id) where sheet_name='CT_PHIEU_GIAMSAT' and row_no=(field->>'row_no')::int;end if;
 end loop;
 insert into nk_checklist_versions(form_id,actor_id,request_id,header,details,previous_header,previous_details) values(form_id,who,rid,jsonb_build_object('row_no',row_num,'data',final_header),marks,prev.data,prevmarks);
 return jsonb_build_object('id',form_id,'row_no',row_num);
end $$;
revoke all on function nk_save_checklist(uuid,uuid,jsonb,jsonb,int,jsonb) from public,anon,authenticated;
grant execute on function nk_save_checklist(uuid,uuid,jsonb,jsonb,int,jsonb) to service_role;
create or replace function nk_checklist_evidence_access(who uuid, ref text, editing boolean)
returns boolean language sql stable set search_path=public as $$
 select count(*)=1 and coalesce(bool_and(cx_source_unit(r.data)='general' and a.active and a.unit='general'
   and a.team_lead and a.work_view and (not editing or a.work_edit)
   and nullif(cx_key(coalesce(nullif(a.team_department,''),a.department)),'')=cx_key(r.data->>'Bộ phận')),false)
 from ksnk_legacy_rows r cross join cx_people a
 where a.id=who and r.sheet_name='PHIEU_GIAMSAT'
 and coalesce(nullif(r.data->>'Mã phiếu',''),r.data->>'ID')=split_part(ref,':',1)
$$;
revoke all on function nk_checklist_evidence_access(uuid,text,boolean) from public,anon,authenticated;
grant execute on function nk_checklist_evidence_access(uuid,text,boolean) to service_role;



-- supabase/20261121_quyen_bao_cao.sql

create table if not exists public.nk_report_permissions (
 person uuid primary key references public.cx_people(id),
 scope text not null check(scope in ('none','self','team','hospital')),
 can_export boolean not null default false,
 version uuid not null default gen_random_uuid(),
 changed_by uuid not null references public.cx_people(id),
 changed_at timestamptz not null default now(),
 check(scope <> 'none' or not can_export)
);
create table if not exists public.nk_report_permission_history (
 id bigint generated always as identity primary key,
 person uuid not null, previous_value jsonb, current_value jsonb not null,
 changed_at timestamptz not null default now()
);
alter table public.nk_report_permissions enable row level security;
alter table public.nk_report_permission_history enable row level security;
revoke all on public.nk_report_permissions,public.nk_report_permission_history from public,anon,authenticated;
grant select,insert,update on public.nk_report_permissions to service_role;
grant select,insert on public.nk_report_permission_history to service_role;
create or replace function public.nk_report_grant(who uuid,target_person uuid,new_scope text,allow_export boolean,previous_version uuid)
returns boolean language plpgsql set search_path=public as $$
declare prev nk_report_permissions; updated nk_report_permissions;
begin
 if not exists(select 1 from cx_people where id=who and active and admin and unit='general') then return false; end if;
 perform 1 from cx_people where id=target_person and active and not admin and unit='general' for update;
 if not found then return false; end if;
 select * into prev from nk_report_permissions where person=target_person;
 if prev.version is distinct from previous_version then return false; end if;
 insert into nk_report_permissions(person,scope,can_export,changed_by)
 values(target_person,new_scope,allow_export,who)
 on conflict(person) do update set scope=excluded.scope,can_export=excluded.can_export,changed_by=who,changed_at=now(),version=gen_random_uuid()
 returning * into updated;
 insert into nk_report_permission_history(person,previous_value,current_value) values(target_person,case when prev.person is null then null else to_jsonb(prev) end,to_jsonb(updated));
 return true;
end $$;
revoke all on function public.nk_report_grant(uuid,uuid,text,boolean,uuid) from public,anon,authenticated;
grant execute on function public.nk_report_grant(uuid,uuid,text,boolean,uuid) to service_role;

create or replace function public.nk_matrix_marks(who uuid,for_export boolean,after_row integer,page_size integer)
returns table(row_no integer,form_id text,header jsonb,mark jsonb) language sql stable set search_path=public as $$
 with eligible as (
 select h.data,coalesce(nullif(h.data->>'Mã phiếu',''),h.data->>'ID') as id
 from cx_people a join nk_report_permissions p on p.person=a.id
 join ksnk_legacy_rows h on h.sheet_name='PHIEU_GIAMSAT' and cx_source_unit(h.data)='general'
 where a.id=who and a.active and a.unit='general' and (not for_export or p.can_export)
 and (p.scope='hospital' or (p.scope='team' and nullif(cx_key(coalesce(nullif(a.team_department,''),a.department)),'')=cx_key(h.data->>'Bộ phận'))
 or (p.scope='self' and nullif(a.staff_code,'')=h.data->>'Mã NV'))
 ), headers as (select id from eligible where nullif(id,'') is not null group by id having count(*)=1)
 select m.row_no,h.id,
 jsonb_build_object('date',coalesce(h.data->>'Ngày giám sát',h.data->>'Ngày'),'staffId',h.data->>'Mã NV','name',coalesce(h.data->>'Họ tên',h.data->>'Họ và tên'),'department',h.data->>'Bộ phận','area',h.data->>'Khu vực','formCode',coalesce(h.data->>'Mã mẫu phiếu',h.id),'formName',h.data->>'Tên phiếu'),
 jsonb_build_object('criterionId',coalesce(m.data->>'Mã tiêu chí',m.data->>'ID'),'group',coalesce(m.data->>'Nhóm tiêu chí',m.data->>'Nhóm'),'content',coalesce(m.data->>'Nội dung tiêu chí',m.data->>'Nội dung'),'result',coalesce(m.data->>'Kết quả',m.data->>'Kết quả chấm'))
 from ksnk_legacy_rows m join headers ids on ids.id=coalesce(nullif(m.data->>'Mã phiếu',''),nullif(m.data->>'Mã phiếu giám sát',''),nullif(m.data->>'Form ID',''),m.legacy_id)
 join eligible h on h.id=ids.id
 where m.sheet_name='CT_PHIEU_GIAMSAT' and cx_source_unit(m.data)='general' and m.row_no>after_row
 and not exists (select from ksnk_legacy_rows other where other.sheet_name='PHIEU_GIAMSAT' and cx_source_unit(other.data)='general' and coalesce(nullif(other.data->>'Mã phiếu',''),other.data->>'ID')=h.id and other.data is distinct from h.data)
 order by m.row_no limit least(1000,greatest(page_size,1))
$$;
revoke all on function public.nk_matrix_marks(uuid,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.nk_matrix_marks(uuid,boolean,integer,integer) to service_role;
create index if not exists nk_check_form_id on public.ksnk_legacy_rows ((coalesce(nullif(data->>'Mã phiếu',''),data->>'ID'))) where sheet_name='PHIEU_GIAMSAT';



-- supabase/20261122_mo_day_du_tac_vu_ca_nhan.sql

-- Quyền vào tác vụ: cá nhân thấy việc mình giao/được giao/được liên quan.
-- Trưởng khoa, điều dưỡng trưởng có quyền toàn khoa. Tổ trưởng chỉ phạm vi tổ.
create or replace function public.nk_work_scope(a public.cx_people,t public.cx_threads)
returns boolean language sql stable set search_path=public as $$
select coalesce(a.active,false) and a.unit='general' and t.units=array['general'] and
case when t.kind='chat'
then a.id=t.owner_id or a.id=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]))
else
 a.id=t.owner_id
 or a.id=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]))
 or (coalesce(a.admin,false) or (coalesce(a.legacy_operator,false) and coalesce(a.work_view,false)))
 or (
   coalesce(a.team_lead,false) and coalesce(a.work_view,false)
   and nullif(trim(coalesce(nullif(a.team_department,''),a.department)), '') is not null
   and (
     case when nullif(trim(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận')), '') is not null
       then cx_key(coalesce(nullif(a.team_department,''),a.department)) =
         cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận'))
       else cardinality(coalesce(t.performers,'{}'::uuid[]))>0
        and not exists(
          select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) u(id)
          left join cx_people p on p.id=u.id
          where p.id is null or p.unit is distinct from a.unit or
          cx_key(p.department) is distinct from
          cx_key(coalesce(nullif(a.team_department,''),a.department))
        )
     end
   )
 )
end
from (select 1) dummy left join public.ksnk_legacy_rows r on r.id=t.source_row
$$;

create or replace function public.nk_save_detail(
 work_id uuid,who uuid,expected integer,rid uuid,label text,details text,deadline date,personal text,opinion text
) returns boolean language plpgsql set search_path=public as $$
declare t public.cx_threads; a public.cx_people; management boolean; participant boolean;
begin
 select * into t from public.cx_threads where id=work_id for update;
 select * into a from public.cx_people where id=who;
 if t.id is null or a.id is null or t.kind not in ('task','reminder')
   or not coalesce(nk_work_scope(a,t),false) or rid is null then return false; end if;
 participant:=coalesce(t.owner_id=who,false)
   or who=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]));
 management:=coalesce(a.admin,false)
   or (coalesce(a.legacy_operator,false) and coalesce(a.work_edit,false))
   or (coalesce(a.team_lead,false) and coalesce(a.work_edit,false) and
       coalesce(nk_work_scope(a,t),false));
 if not (participant or management) then return false; end if;
 if exists(select 1 from public.cx_messages m where m.thread=work_id and m.sender=who and m.request_id=rid)
 then return true; end if;
 if t.seq<>expected or nullif(trim(coalesce(label,'')),'') is null then return false; end if;
 update public.cx_threads set title=label,note=details,due=deadline where id=work_id;
 if management and opinion is not null and t.source_row is not null then
   update public.ksnk_legacy_rows set data=data||jsonb_build_object('Ý kiến quản lý',opinion)
   where id=t.source_row;
 end if;
 insert into public.nk_personal_work_notes(thread,person,note)
 values(work_id,who,coalesce(personal,'')) on conflict(thread,person)
 do update set note=excluded.note;
 perform public.cx_append(work_id,who,'Đã cập nhật tác vụ','[]'::jsonb,rid);
 return true;
end $$;

revoke all on function public.nk_work_scope(public.cx_people,public.cx_threads),
 public.nk_save_detail(uuid,uuid,integer,uuid,text,text,date,text,text)
 from public,anon,authenticated;
grant execute on function public.nk_work_scope(public.cx_people,public.cx_threads),
 public.nk_save_detail(uuid,uuid,integer,uuid,text,text,date,text,text)
 to service_role;



-- supabase/20261122_quyen_nguoi_lap.sql

create or replace function nk_work_scope(a cx_people,t cx_threads) returns boolean language sql stable as $$
 select a.active and a.unit='general' and t.units=array['general'] and
 case when t.kind='chat' then a.id=t.owner_id or a.id=any(t.performers||t.observers)
 else coalesce(t.owner_id=a.id,false) or (a.admin or a.work_view) and (a.admin or a.legacy_operator or (not a.team_lead and (a.id=t.owner_id or a.id=any(t.performers||t.observers)))
 or (a.team_lead and nullif(trim(coalesce(nullif(a.team_department,''),a.department)),'') is not null and
 case when nullif(trim(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận')),'') is not null
 then cx_key(coalesce(nullif(a.team_department,''),a.department))=cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận'))
 else cardinality(t.performers)>0 and not exists(select from unnest(t.performers) u(id) left join cx_people p on p.id=u.id
 where cx_key(p.department) is distinct from cx_key(coalesce(nullif(a.team_department,''),a.department)) or p.unit is distinct from a.unit) end)) end
 from (select 1) dummy left join ksnk_legacy_rows r on r.id=t.source_row
$$;

create or replace function nk_save_detail(work_id uuid,who uuid,expected int,rid uuid,label text,details text,deadline date,personal text,opinion text) returns boolean language plpgsql as $$
declare t cx_threads; a cx_people; management boolean;
begin
 select * into t from cx_threads where id=work_id for update;
 select * into a from cx_people where id=who;
 if t.kind not in ('task','reminder') or not coalesce(nk_work_scope(a,t),false) or not (a.admin or a.work_edit or coalesce(t.owner_id=who,false)) then return false;end if;
 if exists(select from cx_messages m where m.thread=work_id and m.sender=who and m.request_id=rid) then return true;end if;
 if t.seq<>expected then return false;end if;
 management:=a.admin or a.legacy_operator or (a.team_lead and coalesce(nk_work_scope(jsonb_populate_record(a,jsonb_build_object('id',null)),t),false));
 if management or t.owner_id=who then
 update cx_threads set title=label,note=details,due=deadline where id=work_id;
 end if;
 if management and opinion is not null then
 update ksnk_legacy_rows set data=data||jsonb_build_object('Ý kiến quản lý',opinion) where id=t.source_row;
 end if;
 insert into nk_personal_work_notes values(work_id,who,personal) on conflict(thread,person) do update set note=excluded.note;
 perform cx_append(work_id,who,'Đã cập nhật tác vụ','[]',rid);
 return true;
end $$;



-- supabase/20261123_ma_tran_cap_quyen_dong.sql

create table if not exists public.nk_feature_permissions (
 person uuid primary key references public.cx_people(id),
 grants jsonb not null default '{}'::jsonb,
 version uuid not null default gen_random_uuid(),
 changed_by uuid not null references public.cx_people(id),
 changed_at timestamptz not null default now(),
 constraint nk_feature_grants_object check(jsonb_typeof(grants)='object')
);
create table if not exists public.nk_feature_permission_history (
 id bigint generated always as identity primary key,
 person uuid not null references public.cx_people(id),
 changed_by uuid not null references public.cx_people(id),
 previous_grants jsonb,
 current_grants jsonb not null,
 changed_at timestamptz not null default now()
);
create index if not exists nk_feature_permission_history_person
 on public.nk_feature_permission_history(person,changed_at desc);
alter table public.nk_feature_permissions enable row level security;
alter table public.nk_feature_permission_history enable row level security;
revoke all on public.nk_feature_permissions,public.nk_feature_permission_history from public,anon,authenticated;
grant select,insert,update on public.nk_feature_permissions to service_role;
grant select,insert on public.nk_feature_permission_history to service_role;

create or replace function public.nk_set_feature_permissions(
 who uuid,target_person uuid,new_grants jsonb,previous_version uuid
) returns boolean language plpgsql set search_path=public as $$
declare previous public.nk_feature_permissions; updated public.nk_feature_permissions;
begin
 if not exists(select 1 from public.cx_people where id=who and unit='general' and active and admin)
 then return false; end if;
 perform 1 from public.cx_people where id=target_person and unit='general' and active and not admin for update;
 if not found or new_grants is null or jsonb_typeof(new_grants)<>'object' then return false; end if;
 select * into previous from public.nk_feature_permissions where person=target_person for update;
 if previous.version is distinct from previous_version then return false; end if;
 insert into public.nk_feature_permissions(person,grants,changed_by)
 values(target_person,new_grants,who)
 on conflict(person) do update set grants=excluded.grants,version=gen_random_uuid(),
 changed_by=who,changed_at=now() returning * into updated;
 insert into public.nk_feature_permission_history(person,changed_by,previous_grants,current_grants)
 values(target_person,who,case when previous.person is null then null else previous.grants end,updated.grants);
 return true;
end $$;
revoke all on function public.nk_set_feature_permissions(uuid,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.nk_set_feature_permissions(uuid,uuid,jsonb,uuid) to service_role;



-- supabase/20261123_dong_bo_bao_cao_ma_tran.sql

-- The report matrix must use the same grant matrix as report export/UI. Legacy grants
-- remain readable for backwards compatibility; new per-feature overrides win.
create or replace function public.nk_matrix_marks(
 who uuid,for_export boolean,after_row integer,page_size integer
) returns table(row_no integer,form_id text,header jsonb,mark jsonb)
language sql stable set search_path=public as $$
with raw_scope as (
 select a.id,a.staff_code,coalesce(nullif(a.team_department,''),a.department) team_department,
  case when a.admin or (a.legacy_operator and a.work_view) then 'hospital'
       when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
       else 'self' end ceiling,
  case when a.admin then 'hospital'
       else coalesce(fp.grants #>> '{reports,view}',
       case when rp.scope in ('self','team','hospital') then rp.scope end,
       case when a.legacy_operator and a.work_view then 'hospital'
            when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
            else 'self' end) end requested_view,
  case when a.admin then 'hospital'
       else coalesce(fp.grants #>> '{reports,export}',
       case when rp.can_export and rp.scope in ('self','team','hospital') then rp.scope end,
       case when a.legacy_operator and a.work_view then 'hospital'
            when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
            else 'none' end) end requested_export
 from public.cx_people a
 left join public.nk_feature_permissions fp on fp.person=a.id
 left join public.nk_report_permissions rp on rp.person=a.id
 where a.id=who and a.active and a.unit='general'
),
bounded as (
 select x.*,
  (array['none','self','team','hospital']::text[])[least(
    coalesce(array_position(array['none','self','team','hospital']::text[],x.requested_view),1),
    array_position(array['none','self','team','hospital']::text[],x.ceiling)
  )] view_scope,
  (array['none','self','team','hospital']::text[])[least(
    coalesce(array_position(array['none','self','team','hospital']::text[],x.requested_export),1),
    array_position(array['none','self','team','hospital']::text[],x.ceiling)
  )] export_scope
 from raw_scope x
),
access as (
 select b.*,
  case when for_export then (array['none','self','team','hospital']::text[])[least(
     array_position(array['none','self','team','hospital']::text[],b.export_scope),
     array_position(array['none','self','team','hospital']::text[],b.view_scope)
    )] else b.view_scope end permission_scope
 from bounded b
),
eligible as (
 select h.data,coalesce(nullif(h.data->>'Mã phiếu',''),h.data->>'ID') as id
 from access a
 join public.ksnk_legacy_rows h on h.sheet_name='PHIEU_GIAMSAT'
  and public.cx_source_unit(h.data)='general'
 where a.permission_scope<>'none'
 and (a.permission_scope='hospital'
  or (a.permission_scope='team' and nullif(public.cx_key(a.team_department),'')=
      public.cx_key(h.data->>'Bộ phận'))
  or (a.permission_scope='self' and nullif(a.staff_code,'')=h.data->>'Mã NV'))
),
headers as (
 select id from eligible where nullif(id,'') is not null group by id having count(*)=1
)
select m.row_no,h.id,
 jsonb_build_object('date',coalesce(h.data->>'Ngày giám sát',h.data->>'Ngày'),
 'staffId',h.data->>'Mã NV','name',coalesce(h.data->>'Họ tên',h.data->>'Họ và tên'),
 'department',h.data->>'Bộ phận','area',h.data->>'Khu vực',
 'formCode',coalesce(h.data->>'Mã mẫu phiếu',h.id),
 'formName',h.data->>'Tên phiếu'),
 jsonb_build_object('criterionId',coalesce(m.data->>'Mã tiêu chí',m.data->>'ID'),
 'group',coalesce(m.data->>'Nhóm tiêu chí',m.data->>'Nhóm'),
 'content',coalesce(m.data->>'Nội dung tiêu chí',m.data->>'Nội dung'),
 'result',coalesce(m.data->>'Kết quả',m.data->>'Kết quả chấm'))
from public.ksnk_legacy_rows m
join headers ids on ids.id=coalesce(nullif(m.data->>'Mã phiếu',''),
 nullif(m.data->>'Mã phiếu giám sát',''),nullif(m.data->>'Form ID',''),m.legacy_id)
join eligible h on h.id=ids.id
where m.sheet_name='CT_PHIEU_GIAMSAT' and public.cx_source_unit(m.data)='general'
 and m.row_no>after_row
order by m.row_no
limit least(1000,greatest(page_size,1))
$$;
revoke all on function public.nk_matrix_marks(uuid,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.nk_matrix_marks(uuid,boolean,integer,integer) to service_role;



-- supabase/20261123_hr_lock_resigned.sql
-- Khóa tài khoản đã liên kết khi Nhân sự được xác nhận Đã nghỉ việc.
-- Không tự mở lại / nâng quyền khi thay đổi chức vụ hoặc trở lại làm việc.
create or replace function public.nk_hr_lock_resigned_account()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare v_staff_code text;
begin
  if new.sheet_name <> 'DM_NHANVIEN' then return new; end if;
  if lower(trim(coalesce(new.data->>'Trạng thái',''))) <> lower('Đã nghỉ việc') then return new; end if;
  v_staff_code := nullif(trim(coalesce(new.data->>'Mã NV','')), '');
  if v_staff_code is null then return new; end if;
  update public.cx_people
     set active=false,version=gen_random_uuid()
   where unit='general' and cx_people.staff_code is not null
     and lower(trim(cx_people.staff_code))=lower(v_staff_code) and active=true;
  return new;
end;
$$;
drop trigger if exists nk_hr_resignation_lock on public.ksnk_legacy_rows;
create trigger nk_hr_resignation_lock
after insert or update of data on public.ksnk_legacy_rows
for each row when (new.sheet_name='DM_NHANVIEN')
execute function public.nk_hr_lock_resigned_account();


-- supabase/20261124_quy_tac_quyen_theo_chuc_vu.sql

create table if not exists public.nk_role_permission_defaults(
 role text primary key check(role in ('staff','team','chief')),
 grants jsonb not null default '{}'::jsonb check(jsonb_typeof(grants)='object'),
 version uuid not null default gen_random_uuid(),
 changed_by uuid not null references public.cx_people(id),
 changed_at timestamptz not null default now()
);
create table if not exists public.nk_role_permission_history(
 id bigint generated always as identity primary key,
 role text not null check(role in ('staff','team','chief')),
 changed_by uuid not null references public.cx_people(id),
 previous_grants jsonb,
 current_grants jsonb not null,
 changed_at timestamptz not null default now()
);
create index if not exists nk_role_permission_history_role on public.nk_role_permission_history(role,changed_at desc);
alter table public.nk_role_permission_defaults enable row level security;
alter table public.nk_role_permission_history enable row level security;
revoke all on public.nk_role_permission_defaults,public.nk_role_permission_history from public,anon,authenticated;
grant select,insert,update on public.nk_role_permission_defaults to service_role;
grant select,insert on public.nk_role_permission_history to service_role;
create or replace function public.nk_set_role_permission_defaults(
 who uuid,chosen_role text,new_grants jsonb,previous_version uuid
) returns boolean language plpgsql set search_path=public as $$
declare old public.nk_role_permission_defaults; saved public.nk_role_permission_defaults;
begin
 if not exists(select 1 from public.cx_people where id=who and active and admin and unit='general') then return false;end if;
 if chosen_role not in ('staff','team','chief') or new_grants is null or jsonb_typeof(new_grants)<>'object' then return false;end if;
 select * into old from public.nk_role_permission_defaults where role=chosen_role for update;
 if old.version is distinct from previous_version then return false;end if;
 insert into public.nk_role_permission_defaults(role,grants,changed_by)
 values(chosen_role,new_grants,who)
 on conflict(role) do update set grants=excluded.grants,version=gen_random_uuid(),changed_by=who,changed_at=now()
 returning * into saved;
 insert into public.nk_role_permission_history(role,changed_by,previous_grants,current_grants)
 values(chosen_role,who,case when old.role is null then null else old.grants end,saved.grants);
 return true;
end $$;
revoke all on function public.nk_set_role_permission_defaults(uuid,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.nk_set_role_permission_defaults(uuid,text,jsonb,uuid) to service_role;



-- supabase/20261124_bao_cao_quyen_uy_quyen.sql

-- Align SQL report reads with delegated per-person grants and editable role defaults.
-- An explicitly delegated team/hospital scope is allowed even for staff, but export
-- is still limited by the granted view scope and linked department. No row mutations.
create or replace function public.nk_matrix_marks(
 who uuid,for_export boolean,after_row integer,page_size integer
) returns table(row_no integer,form_id text,header jsonb,mark jsonb)
language sql stable set search_path=public as $$
with raw_scope as (
 select a.id,a.staff_code,coalesce(nullif(a.team_department,''),a.department) team_department,
  case when a.admin then 'hospital'
       else coalesce(fp.grants #>> '{reports,view}',
         rd.grants #>> '{reports,view}',
         case when rp.scope in ('self','team','hospital') then rp.scope end,
         case when a.legacy_operator and a.work_view then 'hospital'
              when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
              else 'self' end) end requested_view,
  case when a.admin then 'hospital'
       else coalesce(fp.grants #>> '{reports,export}',
         rd.grants #>> '{reports,export}',
         case when rp.can_export and rp.scope in ('self','team','hospital') then rp.scope end,
         case when a.legacy_operator and a.work_view then 'hospital'
              when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
              else 'none' end) end requested_export
 from public.cx_people a
 left join public.nk_feature_permissions fp on fp.person=a.id
 left join public.nk_report_permissions rp on rp.person=a.id
 left join public.nk_role_permission_defaults rd on rd.role=case
    when a.legacy_operator and a.work_view then 'chief'
    when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
    else 'staff' end
 where a.id=who and a.active and a.unit='general'
),
bounded as (
 select x.*,
  case when x.requested_view in ('none','self','team','hospital') then x.requested_view else 'none' end view_scope,
  case when x.requested_export in ('none','self','team','hospital') then x.requested_export else 'none' end export_scope
 from raw_scope x
),
access as (
 select b.*,
  case when for_export then (array['none','self','team','hospital']::text[])[least(
     array_position(array['none','self','team','hospital']::text[],b.export_scope),
     array_position(array['none','self','team','hospital']::text[],b.view_scope)
    )] else b.view_scope end permission_scope
 from bounded b
),
eligible as (
 select h.data,coalesce(nullif(h.data->>'Mã phiếu',''),h.data->>'ID') as id
 from access a
 join public.ksnk_legacy_rows h on h.sheet_name='PHIEU_GIAMSAT'
  and public.cx_source_unit(h.data)='general'
 where a.permission_scope<>'none'
 and (a.permission_scope='hospital'
  or (a.permission_scope='team' and nullif(public.cx_key(a.team_department),'')=
      public.cx_key(h.data->>'Bộ phận'))
  or (a.permission_scope='self' and nullif(a.staff_code,'')=h.data->>'Mã NV'))
),
headers as (
 select id from eligible where nullif(id,'') is not null group by id having count(*)=1
)
select m.row_no,h.id,
 jsonb_build_object('date',coalesce(h.data->>'Ngày giám sát',h.data->>'Ngày'),
 'staffId',h.data->>'Mã NV','name',coalesce(h.data->>'Họ tên',h.data->>'Họ và tên'),
 'department',h.data->>'Bộ phận','area',h.data->>'Khu vực',
 'formCode',coalesce(h.data->>'Mã mẫu phiếu',h.id),
 'formName',h.data->>'Tên phiếu'),
 jsonb_build_object('criterionId',coalesce(m.data->>'Mã tiêu chí',m.data->>'ID'),
 'group',coalesce(m.data->>'Nhóm tiêu chí',m.data->>'Nhóm'),
 'content',coalesce(m.data->>'Nội dung tiêu chí',m.data->>'Nội dung'),
 'result',coalesce(m.data->>'Kết quả',m.data->>'Kết quả chấm'))
from public.ksnk_legacy_rows m
join headers ids on ids.id=coalesce(nullif(m.data->>'Mã phiếu',''),
 nullif(m.data->>'Mã phiếu giám sát',''),nullif(m.data->>'Form ID',''),m.legacy_id)
join eligible h on h.id=ids.id
where m.sheet_name='CT_PHIEU_GIAMSAT' and public.cx_source_unit(m.data)='general'
 and m.row_no>after_row
order by m.row_no
limit least(1000,greatest(page_size,1))
$$;
revoke all on function public.nk_matrix_marks(uuid,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.nk_matrix_marks(uuid,boolean,integer,integer) to service_role;



-- supabase/20261124_canh_bao_da_nhan_va_nhac_hang_ngay.sql
-- Additive. Work acknowledgement reuses existing signed/actor-checked receipt messages.
-- Daily completion is a separate dated log; no original task row is overwritten.
create table if not exists public.nk_daily_work_confirmations(
 thread uuid not null references public.cx_threads(id) on delete cascade,
 person uuid not null references public.cx_people(id) on delete cascade,
 day date not null,
 confirmed_at timestamptz not null default now(),
 primary key(thread,person,day)
);
create index if not exists nk_daily_work_confirmations_person_day_idx
 on public.nk_daily_work_confirmations(person,day desc);
alter table public.nk_daily_work_confirmations enable row level security;
revoke all on public.nk_daily_work_confirmations from public,anon,authenticated;
grant select,insert on public.nk_daily_work_confirmations to service_role;

create or replace function public.nk_warning_meta(who uuid,work_ids uuid[])
returns jsonb language sql stable set search_path=public as $function$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',t.id,
  'received_by',coalesce((select jsonb_agg(distinct m.sender)
    from public.cx_messages m where m.thread=t.id and m.request_id=m.sender
      and m.sender=any(t.performers)),'[]'::jsonb),
  'daily',coalesce(lower(coalesce(r.data->>'NHẮC HÀNG NGÀY',
     r.data->>'Nhắc hàng ngày',r.data->>'daily','')) in ('có','true','1','x','yes'),false),
  'daily_done_today',exists(select 1 from public.nk_daily_work_confirmations d
    where d.thread=t.id and d.person=who
      and d.day=(now() at time zone 'Asia/Ho_Chi_Minh')::date)
  )),'[]'::jsonb)
 from public.cx_threads t
 join public.cx_people a on a.id=who and a.active and a.unit='general'
 left join public.nk_legacy_rows r on r.id=t.source_row and t.kind='reminder'
 where t.id=any(work_ids) and t.kind in ('task','reminder') and t.units=array['general']
   and public.nk_work_scope(a,t)
$function$;
revoke all on function public.nk_warning_meta(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.nk_warning_meta(uuid,uuid[]) to service_role;

create or replace function public.nk_daily_work_done(who uuid,work_id uuid)
returns boolean language plpgsql set search_path=public as $function$
declare valid boolean;
begin
 select true into valid
 from public.cx_threads t
 join public.cx_people a on a.id=who and a.active and a.unit='general'
 join public.nk_legacy_rows r on r.id=t.source_row
 where t.id=work_id and t.kind='reminder' and t.units=array['general']
   and who=any(t.performers) and t.status not in ('Hoàn thành','Hủy')
   and public.nk_work_scope(a,t)
   and lower(coalesce(r.data->>'NHẮC HÀNG NGÀY',
     r.data->>'Nhắc hàng ngày',r.data->>'daily','')) in ('có','true','1','x','yes')
   and (t.due is null or t.due <= (now() at time zone 'Asia/Ho_Chi_Minh')::date);
 if not coalesce(valid,false) then return false; end if;
 insert into public.nk_daily_work_confirmations(thread,person,day)
 values(work_id,who,(now() at time zone 'Asia/Ho_Chi_Minh')::date)
 on conflict (thread,person,day) do nothing;
 return true;
end $function$;
revoke all on function public.nk_daily_work_done(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nk_daily_work_done(uuid,uuid) to service_role;

create or replace function public.nk_receive_work(t uuid,who uuid)
returns boolean language plpgsql set search_path=public as $function$
begin
 perform 1 from public.cx_threads th
  where th.id=t and th.kind in ('task','reminder')
   and th.units=array['general'] and who=any(th.performers) for update;
 if not found then return false; end if;
 -- A per-person receipt must not generate another notification when repeated.
 perform 1 from public.cx_messages m where m.thread=t
  and m.sender=who and m.request_id=who limit 1;
 if found then return true; end if;
 perform public.cx_append(t,who,'Đã xác nhận nhận việc.','[]'::jsonb,who,null);
 return true;
end $function$;
revoke all on function public.nk_receive_work(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nk_receive_work(uuid,uuid) to service_role;


-- supabase/20261124_uy_quyen_giao_viec_theo_ma_tran.sql

-- Synchronize work scope, detail edits and history with delegated individual/position grants.
create or replace function public.nk_work_feature_scope(a public.cx_people,feature text,action text)
returns text language sql stable set search_path=public as $$
with role_name as (
 select case when a.legacy_operator and a.work_view then 'chief'
             when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
             else 'staff' end r
), permissions as (
 select coalesce(case when a.admin then 'hospital' end,
   fp.grants #>> array[feature,action],
   rp.grants #>> array[feature,action],
   case when action='view' or action='history' or action='edit' then
    case when a.legacy_operator and a.work_view then 'hospital'
         when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
         when action='edit' then 'self' else 'self' end
   when action in ('create','delete') then
    case when a.legacy_operator and a.work_view and a.work_edit then 'hospital'
         when a.team_lead and a.work_role_reviewed and a.work_view and a.work_edit then 'team'
         else 'none' end else 'none' end) as requested,
 coalesce(case when a.admin then 'hospital' end,
   fp.grants #>> array[feature,'view'],
   rp.grants #>> array[feature,'view'],
   case when a.legacy_operator and a.work_view then 'hospital'
        when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
        else 'self' end) as view_scope
 from role_name role
 left join public.nk_feature_permissions fp on fp.person=a.id
 left join public.nk_role_permission_defaults rp on rp.role=role.r
)
select case when requested not in ('none','self','team','hospital') then 'none'
            when requested='none' then 'none'
            when action='view' then requested
            when view_scope not in ('none','self','team','hospital') then 'none'
            when array_position(array['none','self','team','hospital'],requested)
              >array_position(array['none','self','team','hospital'],view_scope) then view_scope
            else requested end
from permissions
$$;
revoke all on function public.nk_work_feature_scope(public.cx_people,text,text) from public,anon,authenticated;
grant execute on function public.nk_work_feature_scope(public.cx_people,text,text) to service_role;

CREATE OR REPLACE FUNCTION public.nk_work_scope(a cx_people, t cx_threads)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
select coalesce(a.active,false) and a.unit='general' and t.units=array['general'] and
(t.kind='chat' or public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')<>'none') and
case when t.kind='chat'
then a.id=t.owner_id or a.id=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]))
else
 a.id=t.owner_id
 or a.id=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]))
 or public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')='hospital'
 or (
   public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')='team'
   and nullif(trim(coalesce(nullif(a.team_department,''),a.department)), '') is not null
   and (
     case when nullif(trim(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận')), '') is not null
       then cx_key(coalesce(nullif(a.team_department,''),a.department)) =
         cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận'))
       else cardinality(coalesce(t.performers,'{}'::uuid[]))>0
        and not exists(
          select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) u(id)
          left join cx_people p on p.id=u.id
          where p.id is null or p.unit is distinct from a.unit or
          cx_key(p.department) is distinct from
          cx_key(coalesce(nullif(a.team_department,''),a.department))
        )
     end
   )
 )
end
from (select 1) dummy left join public.ksnk_legacy_rows r on r.id=t.source_row
$function$;

CREATE OR REPLACE FUNCTION public.nk_save_detail(work_id uuid, who uuid, expected integer, rid uuid, label text, details text, deadline date, personal text, opinion text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare t public.cx_threads; a public.cx_people; management boolean; participant boolean;
begin
 select * into t from public.cx_threads where id=work_id for update;
 select * into a from public.cx_people where id=who;
 if t.id is null or a.id is null or t.kind not in ('task','reminder')
   or not coalesce(nk_work_scope(a,t),false) or rid is null then return false; end if;
 participant:=coalesce(t.owner_id=who,false)
   or who=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]));
 management:=public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'edit') in ('team','hospital')
   and coalesce(public.nk_work_scope(a,t),false);
 if public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'edit')='none' then return false; end if;
 if not (participant or management) then return false; end if;
 if exists(select 1 from public.cx_messages m where m.thread=work_id and m.sender=who and m.request_id=rid)
 then return true; end if;
 if t.seq<>expected or nullif(trim(coalesce(label,'')),'') is null then return false; end if;
 update public.cx_threads set title=label,note=details,due=deadline where id=work_id;
 if management and opinion is not null and t.source_row is not null then
   update public.ksnk_legacy_rows set data=data||jsonb_build_object('Ý kiến quản lý',opinion)
   where id=t.source_row;
 end if;
 insert into public.nk_personal_work_notes(thread,person,note)
 values(work_id,who,coalesce(personal,'')) on conflict(thread,person)
 do update set note=excluded.note;
 perform public.cx_append(work_id,who,'Đã cập nhật tác vụ','[]'::jsonb,rid);
 return true;
end $function$;

CREATE OR REPLACE FUNCTION public.nk_create_work(sheet text, fields jsonb, who uuid)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
declare creator text; author_key text; src bigint; n integer;
begin
 if sheet not in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') then raise exception 'Loại phiếu không hợp lệ';end if;
 select case when admin and staff_code is null then username else name end into strict creator
 from cx_people where id=who and active and unit='general'
 and public.nk_work_feature_scope(cx_people,case when sheet='GIAO VIỆC' then 'tasks' else 'reminders' end,'create') in ('team','hospital');
 author_key:=case sheet when 'GIAO VIỆC' then 'Người giao việc' else 'NGƯỜI NHẮC' end;
 perform pg_advisory_xact_lock(hashtext(sheet));
 select coalesce(max(row_no),0)+1 into n from ksnk_legacy_rows where sheet_name=sheet;
 insert into nk_legacy_rows(sheet_name,row_no,legacy_id,data)
 values(sheet,n,coalesce(fields->>'ID',fields->>'MÃ NHẮC VIỆC',sheet||':'||n),fields||jsonb_build_object(author_key,creator))
 returning id into src;
 update cx_threads set source_creator_id=who where source_row=src;
 if not found then raise exception 'Không liên kết được người tạo với cuộc trao đổi';end if;
 return n;
end $function$;

CREATE OR REPLACE FUNCTION public.cx_history(who uuid, k text, scope text, skip_rows integer)
 RETURNS TABLE(title text, ref text, day text, status text, details text, roles text)
 LANGUAGE sql
 STABLE
AS $function$
 select coalesce(r.data->>'Tiêu đề công việc',r.data->>'Tiêu đề',r.data->>'TIÊU ĐỀ NHẮC VIỆC',r.data->>'Tiêu đề nhắc việc',''),
 coalesce(r.data->>'ID',r.data->>'MÃ NHẮC VIỆC',r.legacy_id),coalesce(r.data->>'Ngày kết thúc',r.data->>'NGÀY NHẮC',r.data->>'Ngày nhắc',''),
 coalesce(r.data->>'Trạng thái NV',r.data->>'TRẠNG THÁI',r.data->>'Trạng thái',''),
 coalesce(r.data->>'Nội dung / Mô tả',r.data->>'NỘI DUNG / GHI CHÚ',r.data->>'Nội dung',''),
 (select string_agg(w.role||' · '||coalesce(s.name,w.token),'; ' order by w.role,w.token) from cx_work_people w
 left join cx_staff_catalog s on s.unit=w.unit and s.code=w.staff_code and s.copies=1 where w.source_id=r.id)
 from ksnk_legacy_rows r join cx_people p on p.id=who and p.active
 where r.sheet_name=case k when 'task' then 'GIAO VIỆC' when 'reminder' then 'NHAC_VIEC_GHI_CHU' end
 and (scope='all' or scope=cx_source_unit(r.data))
 and public.nk_work_feature_scope(p,case when k='task' then 'tasks' else 'reminders' end,'history')<>'none'
 and (p.admin or exists(select 1 from public.cx_threads t where t.source_row=r.id and public.nk_work_scope(p,t))
  or exists(select from cx_work_people w join cx_staff_catalog s on s.unit=w.unit and s.code=w.staff_code and s.copies=1
 where w.source_id=r.id and w.unit=p.unit and w.staff_code=p.staff_code))
 order by r.row_no desc limit 80 offset greatest(skip_rows,0)
$function$;



-- supabase/20261127_phe_duyet_linh_dong.sql

-- Staged, additive approval RPCs. No changes to existing records on install.
-- All functions are invoker-security and service_role-only.
create or replace function public.nk_approval_position(p public.cx_people)
returns text language sql stable set search_path=public as $$
 select case translate(regexp_replace(normalize(public.cx_key(coalesce(nullif(r.data->>'Chức vụ',''),r.data->>'Chức danh','')),NFD),U&'[\0300-\036f]','','g'),'đ','d')
 when 'truong khoa' then 'Trưởng khoa' when 'pho khoa' then 'Phó khoa'
 when 'dieu duong truong' then 'Điều dưỡng trưởng' when 'dd truong' then 'Điều dưỡng trưởng'
 when 'to truong' then 'Tổ trưởng' when 'to truong bo phan' then 'Tổ trưởng'
 when 'nhan vien' then 'Nhân viên' when 'nv' then 'Nhân viên'
 when 'ho ly' then 'Nhân viên' when 'xu ly dung cu' then 'Nhân viên'
 when 'nhan vien xu ly dung cu' then 'Nhân viên' when 'nhan vien giam sat' then 'Nhân viên'
 when 'nhan vien giat la' then 'Nhân viên' when 'giam sat' then 'Nhân viên'
 when 'giat la' then 'Nhân viên' when 'dung cu' then 'Nhân viên'
 when 'nv dung cu' then 'Nhân viên' when 'nhan vien dung cu' then 'Nhân viên'
 when 'ky thuat vien' then 'Nhân viên' when 'ktv' then 'Nhân viên' end
 from public.cx_staff_catalog s join public.ksnk_legacy_rows r on r.id=s.source_id
 where p.active and p.unit='general' and nullif(p.staff_code,'') is not null
 and s.unit=p.unit and s.code=public.cx_key(p.staff_code) and s.copies=1
 and translate(regexp_replace(normalize(public.cx_key(coalesce(r.data->>'Trạng thái','')),NFD),U&'[\0300-\036f]','','g'),'đ','d') in ('','dang lam viec','dang lam','lam viec','hoat dong')
$$;
create or replace function public.nk_approval_rank(pos text)
returns integer language sql immutable set search_path=public as $$
 select case pos when 'Trưởng khoa' then 3 when 'Phó khoa' then 2 when 'Điều dưỡng trưởng' then 2 when 'Tổ trưởng' then 1 when 'Nhân viên' then 0 else -1 end
$$;
create or replace function public.nk_approval_scope(p public.cx_people,k text)
returns text language sql stable set search_path=public as $$
 with policy as (
 select coalesce(fp.grants #>> array[k,'approve'],rp.grants #>> array[k,'approve'],
 case when k='reminders' then coalesce(fp.grants #>> array['tasks','approve'],rp.grants #>> array['tasks','approve']) end,
 case when p.admin or (p.legacy_operator and p.work_view) then 'hospital'
 when p.team_lead and p.work_role_reviewed and p.work_view then 'team' else 'none' end) as grant_scope,
 public.nk_work_feature_scope(p,k,'view') as view_scope
 from (select 1) dummy
 left join public.nk_feature_permissions fp on fp.person=p.id
 left join public.nk_role_permission_defaults rp on rp.role=case when p.legacy_operator and p.work_view then 'chief' when p.team_lead and p.work_role_reviewed and p.work_view then 'team' else 'staff' end
 )
 select case when not coalesce(p.active and p.can_approve_work and p.work_edit and (p.admin or p.legacy_operator or (p.team_lead and p.work_role_reviewed)),false) then 'none'
 when grant_scope in ('hospital','team') and view_scope in ('hospital','team')
 then case when grant_scope='team' or view_scope='team' then 'team' else 'hospital' end else 'none' end from policy
$$;
create or replace function public.nk_approval_eligible(p public.cx_people,t public.cx_threads,requester text)
returns boolean language sql stable set search_path=public as $$
 select coalesce(public.nk_approval_rank(public.nk_approval_position(p))>0
 and p.id::text<>coalesce(requester,'') and not(p.id=any(coalesce(t.performers,'{}'::uuid[])))
 and public.nk_work_scope(p,t)
 and (public.nk_approval_scope(p,case when t.kind='task' then 'tasks' else 'reminders' end)='hospital'
 or (public.nk_approval_scope(p,case when t.kind='task' then 'tasks' else 'reminders' end)='team'
 and nullif(public.cx_key(coalesce(nullif(p.team_department,''),p.department)),'') is not null
 and (nullif(public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận','')),'') is null
 or public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận',''))=public.cx_key(coalesce(nullif(p.team_department,''),p.department)))
 and cardinality(coalesce(t.performers,'{}'::uuid[]))>0
 and not exists(select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) q(id)
 left join public.cx_people person on person.id=q.id where person.id is null or person.unit is distinct from p.unit or public.cx_key(person.department) is distinct from public.cx_key(coalesce(nullif(p.team_department,''),p.department))))),false)
 from public.ksnk_legacy_rows r where r.id=t.source_row
$$;
create or replace function public.nk_approval_context(who uuid,work_id uuid)
returns jsonb language plpgsql stable set search_path=public as $$
declare t public.cx_threads;a public.cx_people;d jsonb;h jsonb;st text;pos text;owner uuid;assigned text;requester text;
 can_review boolean:=false;can_submit boolean:=false;can_reopen boolean:=false;prev_rank integer;ver integer;opts jsonb;
begin
 select * into t from public.cx_threads where id=work_id and kind in ('task','reminder');
 select * into a from public.cx_people where id=who and active and unit='general';
 if t.id is null or a.id is null or not coalesce(public.nk_work_scope(a,t),false) then return null;end if;
 select data into d from public.ksnk_legacy_rows where id=t.source_row and sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end;
 if d is null then return null;end if;
 h=coalesce(nullif(d->>'Lịch sử phê duyệt',''),'[]')::jsonb;
 if jsonb_typeof(h)<>'array' then return null;end if;
 ver=coalesce((d->>'Phiên bản phê duyệt')::int,1);
 st=coalesce(nullif(d->>'Trạng thái phê duyệt',''),case when t.kind='task' then 'CHƯA XIN Ý KIẾN' else 'KHÔNG YÊU CẦU' end);
 pos=public.nk_approval_position(a);owner=coalesce(t.source_creator_id,t.owner_id);
 assigned=d->>'Tài khoản duyệt';requester=d->>'Người xin duyệt ID';
 can_review=coalesce(st='CHỜ PHÊ DUYỆT' and assigned=who::text and nullif(requester,'') is not null and public.nk_approval_eligible(a,t,requester),false);
 can_reopen=coalesce(st in ('TỪ CHỐI','ĐÃ PHÊ DUYỆT') and assigned=who::text and nullif(requester,'') is not null and public.nk_approval_eligible(a,t,requester),false);
 can_submit=coalesce(pos is not null and st in ('CHƯA XIN Ý KIẾN','KHÔNG YÊU CẦU','ĐÃ PHÊ DUYỆT','YÊU CẦU BỔ SUNG') and
 public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'edit')<>'none'
 and (who=owner or who=any(coalesce(t.performers,'{}'::uuid[])) or
 (public.nk_approval_eligible(a,t,'') and exists(select 1 from jsonb_array_elements(h) e where e->>'actor'=who::text and lower(e->>'action') in ('approve','forward','consult') and coalesce((e->>'version')::int,1)=ver))),false);
 prev_rank=public.nk_approval_rank(pos);
 if can_review or can_submit then
 select greatest(prev_rank,coalesce(max(public.nk_approval_rank(coalesce(e->>'actorPosition',public.nk_approval_position(p)))),-1)) into prev_rank
 from jsonb_array_elements(h) e left join public.cx_people p on p.id::text=e->>'actor'
 where lower(e->>'action') in ('approve','forward','consult') and coalesce((e->>'version')::int,1)=ver;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'staffCode',p.staff_code,'position',public.nk_approval_position(p),'department',p.department,'isOwner',p.id=owner) order by (p.id=owner) desc,public.nk_approval_rank(public.nk_approval_position(p)),p.name,p.id),'[]'::jsonb) into opts
 from public.cx_people p where public.nk_approval_eligible(p,t,who::text)
 and ((st='YÊU CẦU BỔ SUNG' and p.id::text=assigned and not can_review)
 or (public.nk_approval_rank(public.nk_approval_position(p))>prev_rank and not exists(select 1 from jsonb_array_elements(h) e where e->>'actor'=p.id::text and lower(e->>'action') in ('approve','forward','consult') and coalesce((e->>'version')::int,1)=ver)));
 else opts='[]'::jsonb;end if;
 return jsonb_build_object('status',st,'revision',jsonb_array_length(h),'version',ver,'history',h,'canSubmit',can_submit,'canReview',can_review,'canReopen',can_reopen,'reviewer',assigned,'owner',owner,'ownerPosition',(select public.nk_approval_position(p) from public.cx_people p where p.id=owner),'actorPosition',pos,'candidates',opts);
end $$;
create or replace function public.nk_work_decision_v2(who uuid,work_id uuid,rid uuid,operation text,reviewer uuid,note text,expected text,expected_revision int,evaluation text default null)
returns boolean language plpgsql set search_path=public as $$
declare t public.cx_threads;a public.cx_people;m public.cx_people;r public.ksnk_legacy_rows;d jsonb;h jsonb;ctx jsonb;prior jsonb;event jsonb;
 st text;new_state text;v int;target uuid;recipients uuid[];old_reviewer uuid;old_requester uuid;assigned uuid;label text;event_kind text;message text;
begin
 if rid is null or operation not in ('request','approve','forward','consult','supplement','reject','reopen') or note is null or length(note)>2000 then return false;end if;
 note=trim(note);
 select * into t from public.cx_threads where id=work_id and kind in ('task','reminder') for update;
 if not found then return false;end if;
 select * into a from public.cx_people where id=who and active and unit='general';
 if not found then return false;end if;
 select * into r from public.ksnk_legacy_rows where id=t.source_row and sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end for update;
 if not found then return false;end if;
 ctx=public.nk_approval_context(who,work_id);
 if ctx is null then return false;end if;
 d=r.data;h=ctx->'history';st=ctx->>'status';v=(ctx->>'version')::int;
 select e into prior from jsonb_array_elements(h) e where e->>'requestId'=rid::text limit 1;
 if found then return coalesce(prior->>'actor'=who::text and prior->>'action'=operation and prior->>'opinion'=note and prior->>'inputReviewer'=coalesce(reviewer::text,'') and prior->>'evaluation'=coalesce(evaluation,''),false);end if;
 if st is distinct from expected or (ctx->>'revision')::int is distinct from expected_revision then return false;end if;
 select p.id into old_reviewer from public.cx_people p where p.id::text=d->>'Tài khoản duyệt';
 select p.id into old_requester from public.cx_people p where p.id::text=d->>'Người xin duyệt ID';
 if operation in ('request','forward','consult') then
 if note='' or reviewer is null or not exists(select 1 from jsonb_array_elements(ctx->'candidates') c where c->>'id'=reviewer::text) then return false;end if;
 if operation='request' and not (ctx->>'canSubmit')::boolean or operation<>'request' and not (ctx->>'canReview')::boolean then return false;end if;
 select * into m from public.cx_people where id=reviewer;
 assigned=reviewer;new_state='CHỜ PHÊ DUYỆT';
 d=d||jsonb_build_object('Người xin duyệt ID',who,'Tài khoản duyệt',assigned,'Người quản lý phê duyệt',m.name,'Mã người quản lý',m.staff_code,'Chức vụ phê duyệt',public.nk_approval_position(m),'Nội dung xin phê duyệt',note,'Thời gian xin phê duyệt',now(),'Phản hồi quản lý','','Ngày phê duyệt','');
 label=case operation when 'request' then 'XIN PHÊ DUYỆT' when 'forward' then 'ĐỒNG Ý VÀ TRÌNH CẤP TRÊN' else 'ĐÃ XEM XÉT VÀ XIN Ý KIẾN' end;
 else
 assigned=old_reviewer;
 if operation='reopen' then
 if not (ctx->>'canReopen')::boolean or note='' then return false;end if;
 new_state='YÊU CẦU BỔ SUNG';label='MỞ LẠI CÓ LÝ DO';v=v+1;
 else
 if not (ctx->>'canReview')::boolean then return false;end if;
 if operation in ('reject','supplement') and note='' then return false;end if;
 new_state=case operation when 'approve' then 'ĐÃ PHÊ DUYỆT' when 'supplement' then 'YÊU CẦU BỔ SUNG' else 'TỪ CHỐI' end;
 label=case operation when 'approve' then 'ĐÃ PHÊ DUYỆT' when 'supplement' then 'YÊU CẦU BỔ SUNG' else 'TỪ CHỐI PHÊ DUYỆT' end;
 end if;
 select * into m from public.cx_people where id=assigned;
 d=d||jsonb_build_object('Phản hồi quản lý',note,'Ngày phê duyệt',now());
 end if;
 if evaluation is not null then
 if operation not in ('approve','reject','supplement','forward','consult') or evaluation not in ('CHƯA BẮT ĐẦU','XUẤT SẮC','TỐT','KHÁ','CHƯA ĐẠT_LÀM LẠI','KÉM','QUÁ HẠN') then return false;end if;
 d=d||jsonb_build_object('Đánh giá quản lý',evaluation,'Đánh giá quản lý hiện tại',evaluation,'Người đánh giá hiện tại',a.name,'Thời gian đánh giá hiện tại',now());
 end if;
 event=jsonb_build_object('action',operation,'status',new_state,'at',now(),'actor',who,'actorPosition',ctx->>'actorPosition','managerName',a.name,'reviewer',assigned,'reviewerPosition',public.nk_approval_position(m),'reviewerName',m.name,'opinion',note,'requestId',rid,'inputReviewer',coalesce(reviewer::text,''),'evaluation',coalesce(evaluation,''),'version',v);
 perform set_config('ksnk.reopening',t.id::text,true);
 update public.ksnk_legacy_rows set data=d||jsonb_build_object('Trạng thái phê duyệt',new_state,'Lịch sử phê duyệt',(h||jsonb_build_array(event))::text,'Phiên bản phê duyệt',v) where id=r.id;
 perform set_config('ksnk.reopening','',true);
 if old_reviewer is not null then
 update public.nk_work_events set handled_at=coalesce(handled_at,now()) where thread=t.id and recipient=old_reviewer and kind='CHỜ PHÊ DUYỆT' and handled_at is null;
 end if;
 recipients=case when operation='request' then array[assigned] else array_append(array_append(array_append(coalesce(t.performers,'{}'::uuid[]),coalesce(t.source_creator_id,t.owner_id)),old_requester),case when operation in ('forward','consult') then assigned else null end) end;
 for target in select distinct x from unnest(recipients) x where x is not null and x<>who loop
 if exists(select 1 from public.cx_people p where p.id=target and p.active and public.nk_work_scope(p,t)) then
 event_kind=case when new_state='CHỜ PHÊ DUYỆT' and target=assigned then 'CHỜ PHÊ DUYỆT' when operation in ('forward','consult') then label else new_state end;
 insert into public.nk_work_events(thread,sender,recipient,request_id,kind,body) values(t.id,who,target,rid,event_kind,left(note,180)) on conflict do nothing;
 end if;
 end loop;
 message=label||' · '||a.name||' — '||coalesce(ctx->>'actorPosition','')||case when operation in ('request','forward','consult') then E'\nĐến: '||m.name||' — '||coalesce(public.nk_approval_position(m),'') else '' end||E'\n'||note;
 perform public.cx_append(t.id,who,message,'[]'::jsonb,rid);
 return true;
end $$;
revoke all on function public.nk_approval_position(public.cx_people),public.nk_approval_rank(text),public.nk_approval_scope(public.cx_people,text),public.nk_approval_eligible(public.cx_people,public.cx_threads,text),public.nk_approval_context(uuid,uuid),public.nk_work_decision_v2(uuid,uuid,uuid,text,uuid,text,text,int,text) from public,anon,authenticated;
grant execute on function public.nk_approval_position(public.cx_people),public.nk_approval_rank(text),public.nk_approval_scope(public.cx_people,text),public.nk_approval_eligible(public.cx_people,public.cx_threads,text),public.nk_approval_context(uuid,uuid),public.nk_work_decision_v2(uuid,uuid,uuid,text,uuid,text,text,int,text) to service_role;



-- supabase/20261127_dong_bo_chuc_vu_phe_duyet.sql

-- Normalize only HR labels; preserve the original identity/code comparison function.
create or replace function public.nk_approval_position(p public.cx_people)
returns text language sql stable set search_path=public as $$
 select case translate(regexp_replace(normalize(public.cx_key(coalesce(nullif(r.data->>'Chức vụ',''),r.data->>'Chức danh','')),NFD),U&'[\0300-\036f]','','g'),'đ','d')
 when 'truong khoa' then 'Trưởng khoa' when 'pho khoa' then 'Phó khoa'
 when 'dieu duong truong' then 'Điều dưỡng trưởng' when 'dd truong' then 'Điều dưỡng trưởng'
 when 'to truong' then 'Tổ trưởng' when 'to truong bo phan' then 'Tổ trưởng'
 when 'nhan vien' then 'Nhân viên' when 'nv' then 'Nhân viên'
 when 'ho ly' then 'Nhân viên' when 'xu ly dung cu' then 'Nhân viên'
 when 'nhan vien xu ly dung cu' then 'Nhân viên' when 'nhan vien giam sat' then 'Nhân viên'
 when 'nhan vien giat la' then 'Nhân viên' when 'giam sat' then 'Nhân viên'
 when 'giat la' then 'Nhân viên' when 'dung cu' then 'Nhân viên'
 when 'nv dung cu' then 'Nhân viên' when 'nhan vien dung cu' then 'Nhân viên'
 when 'ky thuat vien' then 'Nhân viên' when 'ktv' then 'Nhân viên' end
 from public.cx_staff_catalog s join public.ksnk_legacy_rows r on r.id=s.source_id
 where p.active and p.unit='general' and nullif(p.staff_code,'') is not null
 and s.unit=p.unit and s.code=public.cx_key(p.staff_code) and s.copies=1
 and translate(regexp_replace(normalize(public.cx_key(coalesce(r.data->>'Trạng thái','')),NFD),U&'[\0300-\036f]','','g'),'đ','d') in ('','dang lam viec','dang lam','lam viec','hoat dong')
$$;
revoke all on function public.nk_approval_position(public.cx_people) from public,anon,authenticated;
grant execute on function public.nk_approval_position(public.cx_people) to service_role;



-- supabase/20261127_xoa_tac_vu_theo_quyen.sql

create or replace function public.nk_work_feature_scope(a public.cx_people,feature text,action text)
returns text language sql stable set search_path=public as $$
with role_name as (
 select case when a.legacy_operator and a.work_view then 'chief'
             when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
             else 'staff' end r
), permissions as (
 select coalesce(case when a.admin then 'hospital' end,
   fp.grants #>> array[feature,action],
   rp.grants #>> array[feature,action],
   case when action='view' or action='history' or action='edit' then
    case when a.legacy_operator and a.work_view then 'hospital'
         when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
         when action='edit' then 'self' else 'self' end
   when action in ('create','delete') then
    case when a.legacy_operator and a.work_view and a.work_edit then 'hospital'
         when a.team_lead and a.work_role_reviewed and a.work_view and a.work_edit then 'team'
         when action='delete' and feature='reminders' and not (a.legacy_operator or a.team_lead) then 'self'
         else 'none' end else 'none' end) as requested,
 coalesce(case when a.admin then 'hospital' end,
   fp.grants #>> array[feature,'view'],
   rp.grants #>> array[feature,'view'],
   case when a.legacy_operator and a.work_view then 'hospital'
        when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
        else 'self' end) as view_scope
 from role_name role
 left join public.nk_feature_permissions fp on fp.person=a.id
 left join public.nk_role_permission_defaults rp on rp.role=role.r
)
select case when requested not in ('none','self','team','hospital') then 'none'
            when requested='none' then 'none'
            when action='view' then requested
            when view_scope not in ('none','self','team','hospital') then 'none'
            when array_position(array['none','self','team','hospital'],requested)
              >array_position(array['none','self','team','hospital'],view_scope) then view_scope
            else requested end
from permissions
$$;
revoke all on function public.nk_work_feature_scope(public.cx_people,text,text) from public,anon,authenticated;
grant execute on function public.nk_work_feature_scope(public.cx_people,text,text) to service_role;


-- Private archive, retaining the source and thread snapshot before any deletion.
create table if not exists public.nk_deleted_work_archive(
 source_id bigint primary key, thread_id uuid not null, kind text not null,
 deleted_by uuid not null, deleted_at timestamptz not null default now(),
 source_snapshot jsonb not null, thread_snapshot jsonb not null
);
alter table public.nk_deleted_work_archive enable row level security;
revoke all on public.nk_deleted_work_archive from public,anon,authenticated;
grant select,insert on public.nk_deleted_work_archive to service_role;
create or replace function public.nk_work_delete_allowed(a public.cx_people,t public.cx_threads)
returns boolean language sql stable set search_path=public as $$
 select coalesce(a.active and a.unit='general' and t.units=array['general'] and
 t.kind in ('task','reminder') and public.nk_work_scope(a,t)
 and coalesce(r.data->>'Trạng thái phê duyệt','')<>'ĐÃ PHÊ DUYỆT'
 and case public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'delete')
 when 'hospital' then true
 when 'team' then (nullif(public.cx_key(coalesce(nullif(a.team_department,''),a.department)),'') is not null
 and (nullif(public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận','')),'') is null or public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận',''))=public.cx_key(coalesce(nullif(a.team_department,''),a.department)))
 and cardinality(coalesce(t.performers,'{}'::uuid[]))>0
 and not exists(select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) u(id)
 left join public.cx_people p on p.id=u.id where p.id is null or p.unit is distinct from a.unit or public.cx_key(p.department) is distinct from public.cx_key(coalesce(nullif(a.team_department,''),a.department))))
 or (t.kind='reminder' and (a.id=coalesce(t.source_creator_id,t.owner_id) or a.id=any(coalesce(t.performers,'{}'::uuid[]))))
 when 'self' then (a.id=coalesce(t.source_creator_id,t.owner_id) or (t.kind='reminder' and a.id=any(coalesce(t.performers,'{}'::uuid[]))))
 else false end,false)
 from public.ksnk_legacy_rows r where r.id=t.source_row and r.sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end
$$;
create or replace function public.nk_work_delete_options(who uuid,source_ids bigint[])
returns table(source_id bigint,can_delete boolean) language sql stable set search_path=public as $$
 select t.source_row::bigint,coalesce(public.nk_work_delete_allowed(a,t),false)
 from public.cx_threads t join public.cx_people a on a.id=who
 where t.source_row=any(source_ids) and t.kind in ('task','reminder') and public.nk_work_scope(a,t)
$$;
create or replace function public.nk_work_delete_v2(who uuid,work_id uuid)
returns boolean language plpgsql set search_path=public as $$
declare t public.cx_threads;a public.cx_people;r public.ksnk_legacy_rows;
begin
 select * into t from public.cx_threads where id=work_id and kind in ('task','reminder') for update;
 if not found then return false;end if;
 select * into a from public.cx_people where id=who and active and unit='general';
 if not found then return false;end if;
 select * into r from public.ksnk_legacy_rows where id=t.source_row for update;
 if not found or not coalesce(public.nk_work_delete_allowed(a,t),false) then return false;end if;
 insert into public.nk_deleted_work_archive(source_id,thread_id,kind,deleted_by,source_snapshot,thread_snapshot)
 values(r.id,t.id,t.kind,who,to_jsonb(r),to_jsonb(t));
 update public.nk_work_events set handled_at=coalesce(handled_at,now()),read_at=coalesce(read_at,now()) where thread=t.id;
 delete from public.ksnk_legacy_rows where id=r.id;
 return true;
end $$;
revoke all on function public.nk_work_delete_allowed(public.cx_people,public.cx_threads),public.nk_work_delete_options(uuid,bigint[]),public.nk_work_delete_v2(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nk_work_delete_allowed(public.cx_people,public.cx_threads),public.nk_work_delete_options(uuid,bigint[]),public.nk_work_delete_v2(uuid,uuid) to service_role;



-- supabase/20261128_chuc_vu_pho_khoa.sql
-- Existing accounts keep their effective access until the administrator synchronizes the account.
alter table public.cx_people add column if not exists position_policy text
 check(position_policy in ('deputy','head_nurse'));
alter table public.nk_role_permission_defaults drop constraint nk_role_permission_defaults_role_check,
 add constraint nk_role_permission_defaults_role_check check(role in ('staff','team','chief','deputy','head_nurse'));
alter table public.nk_role_permission_history drop constraint nk_role_permission_history_role_check,
 add constraint nk_role_permission_history_role_check check(role in ('staff','team','chief','deputy','head_nurse'));

-- Keep the reviewed SQL policies, changing only the role lookup in each function.
do $migration$
declare entry record; source text; updated text;
begin
 for entry in select * from (values
 ('public.nk_set_role_permission_defaults(uuid,text,jsonb,uuid)','chosen_role not in (''staff'',''team'',''chief'')','chosen_role not in (''staff'',''team'',''chief'',''deputy'',''head_nurse'')'),
 ('public.nk_matrix_marks(uuid,boolean,integer,integer)','rd.role=case','rd.role=case when a.position_policy=''deputy'' and a.team_lead and a.work_role_reviewed and a.work_view then ''deputy'' when a.position_policy=''head_nurse'' and a.legacy_operator and a.work_role_reviewed and a.work_view then ''head_nurse'''),
 ('public.nk_work_feature_scope(public.cx_people,text,text)','select case when a.legacy_operator and a.work_view then ''chief''','select case when a.position_policy=''deputy'' and a.team_lead and a.work_role_reviewed and a.work_view then ''deputy'' when a.position_policy=''head_nurse'' and a.legacy_operator and a.work_role_reviewed and a.work_view then ''head_nurse'' when a.legacy_operator and a.work_view then ''chief'''),
 ('public.nk_approval_scope(public.cx_people,text)','rp.role=case','rp.role=case when p.position_policy=''deputy'' and p.team_lead and p.work_role_reviewed and p.work_view then ''deputy'' when p.position_policy=''head_nurse'' and p.legacy_operator and p.work_role_reviewed and p.work_view then ''head_nurse''')
 ) as changes(signature,old_text,new_text) loop
  source:=pg_get_functiondef(entry.signature::regprocedure);
  if strpos(source,entry.new_text)>0 then continue; end if;
  updated:=replace(source,entry.old_text,entry.new_text);
  if source=updated then raise exception 'Unexpected definition for %',entry.signature; end if;
  execute updated;
 end loop;
end $migration$;
insert into public.nk_role_permission_defaults(role,grants,changed_by)
 select 'head_nurse',grants,changed_by from public.nk_role_permission_defaults where role='chief'
 on conflict (role) do nothing;
insert into public.nk_role_permission_defaults(role,grants,changed_by)
 select 'deputy',grants,changed_by from public.nk_role_permission_defaults where role='team'
 on conflict (role) do nothing;
-- Map already reviewed accounts only where the baseline and the copied grants are identical.
update public.cx_people p set position_policy='head_nurse'
 where p.position_policy is null and p.unit='general' and p.work_role_reviewed and p.legacy_operator
 and public.nk_approval_position(p)='Điều dưỡng trưởng';
update public.cx_people p set position_policy='deputy'
 where p.position_policy is null and p.unit='general' and p.work_role_reviewed and p.team_lead and not p.legacy_operator
 and public.nk_approval_position(p)='Phó khoa';
notify pgrst,'reload schema';


-- supabase/20261128_pho_khoa_hai_bo_phan.sql
-- Multi-department deputy scope; existing accounts retain their single department.

ALTER TABLE public.cx_people ADD COLUMN IF NOT EXISTS managed_departments text[];
ALTER TABLE public.cx_people ADD CONSTRAINT cx_people_managed_departments_limit CHECK (managed_departments IS NULL OR (cardinality(managed_departments)<=2 AND array_position(managed_departments,NULL) IS NULL));
CREATE OR REPLACE FUNCTION public.nk_managed_department_keys(p public.cx_people) RETURNS text[] LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT ARRAY(SELECT DISTINCT public.cx_key(d) FROM unnest(CASE WHEN p.position_policy='deputy' AND p.team_lead AND p.work_role_reviewed AND cardinality(p.managed_departments) BETWEEN 1 AND 2 AND public.cx_key(p.managed_departments[1])=public.cx_key(p.team_department) THEN p.managed_departments ELSE ARRAY[coalesce(nullif(p.team_department,''),p.department)] END) d WHERE nullif(public.cx_key(d),'') IS NOT NULL)
$$;
REVOKE EXECUTE ON FUNCTION public.nk_managed_department_keys(public.cx_people) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nk_managed_department_keys(public.cx_people) TO service_role;
CREATE OR REPLACE FUNCTION public.nk_approval_eligible(p cx_people, t cx_threads, requester text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
 select coalesce(public.nk_approval_rank(public.nk_approval_position(p))>0
 and p.id::text<>coalesce(requester,'') and not(p.id=any(coalesce(t.performers,'{}'::uuid[])))
 and public.nk_work_scope(p,t)
 and (public.nk_approval_scope(p,case when t.kind='task' then 'tasks' else 'reminders' end)='hospital'
 or (public.nk_approval_scope(p,case when t.kind='task' then 'tasks' else 'reminders' end)='team'
 and cardinality(public.nk_managed_department_keys(p))>0
 and (nullif(public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận','')),'') is null
 or public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận',''))=any(public.nk_managed_department_keys(p)))
 and cardinality(coalesce(t.performers,'{}'::uuid[]))>0
 and not exists(select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) q(id)
 left join public.cx_people person on person.id=q.id where person.id is null or person.unit is distinct from p.unit or not coalesce(public.cx_key(person.department)=any(public.nk_managed_department_keys(p)),false)))),false)
 from public.ksnk_legacy_rows r where r.id=t.source_row
$function$
;
CREATE OR REPLACE FUNCTION public.nk_checklist_evidence_access(who uuid, ref text, editing boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
 select count(*)=1 and coalesce(bool_and(cx_source_unit(r.data)='general' and a.active and a.unit='general'
   and a.team_lead and a.work_view and (not editing or a.work_edit)
   and cx_key(r.data->>'Bộ phận')=any(public.nk_managed_department_keys(a))),false)
 from ksnk_legacy_rows r cross join cx_people a
 where a.id=who and r.sheet_name='PHIEU_GIAMSAT'
 and coalesce(nullif(r.data->>'Mã phiếu',''),r.data->>'ID')=split_part(ref,':',1)
$function$
;
CREATE OR REPLACE FUNCTION public.nk_matrix_marks(who uuid, for_export boolean, after_row integer, page_size integer)
 RETURNS TABLE(row_no integer, form_id text, header jsonb, mark jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with raw_scope as (
 select a.id,a.staff_code,public.nk_managed_department_keys(a) department_keys,
  case when a.admin then 'hospital'
       else coalesce(fp.grants #>> '{reports,view}',
         rd.grants #>> '{reports,view}',
         case when rp.scope in ('self','team','hospital') then rp.scope end,
         case when a.legacy_operator and a.work_view then 'hospital'
              when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
              else 'self' end) end requested_view,
  case when a.admin then 'hospital'
       else coalesce(fp.grants #>> '{reports,export}',
         rd.grants #>> '{reports,export}',
         case when rp.can_export and rp.scope in ('self','team','hospital') then rp.scope end,
         case when a.legacy_operator and a.work_view then 'hospital'
              when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
              else 'none' end) end requested_export
 from public.cx_people a
 left join public.nk_feature_permissions fp on fp.person=a.id
 left join public.nk_report_permissions rp on rp.person=a.id
 left join public.nk_role_permission_defaults rd on rd.role=case when a.position_policy='deputy' and a.team_lead and a.work_role_reviewed and a.work_view then 'deputy' when a.position_policy='head_nurse' and a.legacy_operator and a.work_role_reviewed and a.work_view then 'head_nurse'
    when a.legacy_operator and a.work_view then 'chief'
    when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
    else 'staff' end
 where a.id=who and a.active and a.unit='general'
),
bounded as (
 select x.*,
  case when x.requested_view in ('none','self','team','hospital') then x.requested_view else 'none' end view_scope,
  case when x.requested_export in ('none','self','team','hospital') then x.requested_export else 'none' end export_scope
 from raw_scope x
),
access as (
 select b.*,
  case when for_export then (array['none','self','team','hospital']::text[])[least(
     array_position(array['none','self','team','hospital']::text[],b.export_scope),
     array_position(array['none','self','team','hospital']::text[],b.view_scope)
    )] else b.view_scope end permission_scope
 from bounded b
),
eligible as (
 select h.data,coalesce(nullif(h.data->>'Mã phiếu',''),h.data->>'ID') as id
 from access a
 join public.ksnk_legacy_rows h on h.sheet_name='PHIEU_GIAMSAT'
  and public.cx_source_unit(h.data)='general'
 where a.permission_scope<>'none'
 and (a.permission_scope='hospital'
  or (a.permission_scope='team' and public.cx_key(h.data->>'Bộ phận')=any(a.department_keys))
  or (a.permission_scope='self' and nullif(a.staff_code,'')=h.data->>'Mã NV'))
),
headers as (
 select id from eligible where nullif(id,'') is not null group by id having count(*)=1
)
select m.row_no,h.id,
 jsonb_build_object('date',coalesce(h.data->>'Ngày giám sát',h.data->>'Ngày'),
 'staffId',h.data->>'Mã NV','name',coalesce(h.data->>'Họ tên',h.data->>'Họ và tên'),
 'department',h.data->>'Bộ phận','area',h.data->>'Khu vực',
 'formCode',coalesce(h.data->>'Mã mẫu phiếu',h.id),
 'formName',h.data->>'Tên phiếu'),
 jsonb_build_object('criterionId',coalesce(m.data->>'Mã tiêu chí',m.data->>'ID'),
 'group',coalesce(m.data->>'Nhóm tiêu chí',m.data->>'Nhóm'),
 'content',coalesce(m.data->>'Nội dung tiêu chí',m.data->>'Nội dung'),
 'result',coalesce(m.data->>'Kết quả',m.data->>'Kết quả chấm'))
from public.ksnk_legacy_rows m
join headers ids on ids.id=coalesce(nullif(m.data->>'Mã phiếu',''),
 nullif(m.data->>'Mã phiếu giám sát',''),nullif(m.data->>'Form ID',''),m.legacy_id)
join eligible h on h.id=ids.id
where m.sheet_name='CT_PHIEU_GIAMSAT' and public.cx_source_unit(m.data)='general'
 and m.row_no>after_row
order by m.row_no
limit least(1000,greatest(page_size,1))
$function$
;
CREATE OR REPLACE FUNCTION public.nk_save_checklist(who uuid, rid uuid, header jsonb, marks jsonb, existing_row integer, expected_header jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare a cx_people; prev ksnk_legacy_rows; prevmarks jsonb; oldmark ksnk_legacy_rows;
 field jsonb; final_header jsonb; form_id text; next_no int; row_num int; result jsonb; known int[];
begin
 select * into a from cx_people where id=who and active and unit='general';
 if not found or not(a.admin or (a.legacy_operator or a.team_lead) and a.work_edit and a.work_view) then raise exception 'Thiếu quyền chấm phiếu';end if;
 if rid is null or jsonb_typeof(marks)<>'array' or jsonb_array_length(marks)=0 then raise exception 'Phiếu rỗng';end if;
 if not(a.admin or a.legacy_operator) then
  if cardinality(public.nk_managed_department_keys(a))=0 or not coalesce(cx_key(header->>'Bộ phận')=any(public.nk_managed_department_keys(a)),false)
  or not exists(select from ksnk_legacy_rows where sheet_name='DM_NHANVIEN' and cx_source_unit(data)='general' and nullif(data->>'Mã NV','')=header->>'Mã NV' and cx_key(data->>'Bộ phận')=cx_key(header->>'Bộ phận')) then raise exception 'Ngoài phạm vi bộ phận';end if;
 end if;
 perform pg_advisory_xact_lock(115,211126);
 select jsonb_build_object('id',v.form_id,'row_no',(v.header->>'row_no')::int) into result from nk_checklist_versions v where v.actor_id=who and v.request_id=rid;
 if found then return result;end if;
 if coalesce(existing_row,0)>0 then
  select * into prev from ksnk_legacy_rows where sheet_name='PHIEU_GIAMSAT' and row_no=existing_row and cx_source_unit(data)='general' for update;
  if not found or prev.data is distinct from expected_header then raise exception 'Phiếu vừa thay đổi. Tải lại trước khi lưu';end if;
  if not(a.admin or a.legacy_operator) and cx_key(prev.data->>'Bộ phận') is distinct from cx_key(header->>'Bộ phận') then raise exception 'Ngoài phạm vi bộ phận';end if;
  form_id=coalesce(nullif(prev.data->>'Mã phiếu',''),prev.data->>'ID');row_num=prev.row_no;
  if nullif(form_id,'') is null then raise exception 'Thiếu mã phiếu gốc';end if;
  select coalesce(jsonb_agg(to_jsonb(d) order by d.row_no),'[]'),array_agg(d.row_no order by d.row_no) into prevmarks,known
  from ksnk_legacy_rows d where d.sheet_name='CT_PHIEU_GIAMSAT' and cx_source_unit(d.data)='general' and coalesce(nullif(d.data->>'Mã phiếu',''),nullif(d.data->>'Mã phiếu giám sát',''),nullif(d.data->>'Form ID',''),d.legacy_id)=form_id;
  if coalesce(known,'{}'::int[]) is distinct from array(select (v->>'row_no')::int from jsonb_array_elements(marks) v order by (v->>'row_no')::int) then raise exception 'Danh sách lượt chấm đã thay đổi';end if;
 else
  form_id='PGS-'||rid::text;
  select coalesce(max(row_no),0)+1 into row_num from ksnk_legacy_rows where sheet_name='PHIEU_GIAMSAT';
 end if;
 final_header=coalesce(prev.data,'{}')||header||jsonb_build_object('Mã phiếu',form_id,'Thời gian lưu',now(),'Phiên bản phiếu',rid);
 if prev.id is null then insert into ksnk_legacy_rows(sheet_name,row_no,legacy_id,data) values('PHIEU_GIAMSAT',row_num,form_id,final_header);
 else update ksnk_legacy_rows set data=final_header where id=prev.id;end if;
 select coalesce(max(row_no),0)+1 into next_no from ksnk_legacy_rows where sheet_name='CT_PHIEU_GIAMSAT';
 for field in select * from jsonb_array_elements(marks) loop
  if (field->>'Kết quả') is null then raise exception 'Thiếu kết quả';end if;
  if prev.id is null then insert into ksnk_legacy_rows(sheet_name,row_no,legacy_id,data) values('CT_PHIEU_GIAMSAT',next_no,form_id,(field-'row_no')||jsonb_build_object('Mã phiếu',form_id));next_no=next_no+1;
  else update ksnk_legacy_rows set data=data||(field-'row_no')||jsonb_build_object('Mã phiếu',form_id) where sheet_name='CT_PHIEU_GIAMSAT' and row_no=(field->>'row_no')::int;end if;
 end loop;
 insert into nk_checklist_versions(form_id,actor_id,request_id,header,details,previous_header,previous_details) values(form_id,who,rid,jsonb_build_object('row_no',row_num,'data',final_header),marks,prev.data,prevmarks);
 return jsonb_build_object('id',form_id,'row_no',row_num);
end $function$
;
CREATE OR REPLACE FUNCTION public.nk_team_field(who uuid, row_id bigint, sheets text[], field_name text, previous text, new_value text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
begin
 update ksnk_legacy_rows r set data=r.data||jsonb_build_object(field_name,new_value)
 from cx_people a where a.id=who and a.active and a.unit='general' and a.work_view and a.work_edit
 and r.id=row_id and r.sheet_name=any(sheets) and cx_source_unit(r.data)='general' and (r.data->>field_name) is not distinct from previous
 and (a.legacy_operator or (a.team_lead and cardinality(public.nk_managed_department_keys(a))>0 and cx_key(r.data->>'Bộ phận')=any(public.nk_managed_department_keys(a))));
 return found;
end $function$
;
CREATE OR REPLACE FUNCTION public.nk_team_records(who uuid, sheets text[], fields text[], start_at integer)
 RETURNS TABLE(id bigint, sheet text, department text, fields_data jsonb)
 LANGUAGE sql
 STABLE
AS $function$
 select r.id,r.sheet_name,r.data->>'Bộ phận',coalesce((select jsonb_object_agg(k,v) from jsonb_each(r.data) as e(k,v) where k=any(fields)),'{}'::jsonb)
 from ksnk_legacy_rows r join cx_people a on a.id=who and a.active and a.unit='general' and a.work_view
 where r.sheet_name=any(sheets) and cx_source_unit(r.data)='general'
 and (a.legacy_operator or (a.team_lead and cardinality(public.nk_managed_department_keys(a))>0 and cx_key(r.data->>'Bộ phận')=any(public.nk_managed_department_keys(a))))
 order by r.id desc limit 50 offset greatest(start_at,0)
$function$
;
CREATE OR REPLACE FUNCTION public.nk_work_delete_allowed(a cx_people, t cx_threads)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
 select coalesce(a.active and a.unit='general' and t.units=array['general'] and
 t.kind in ('task','reminder') and public.nk_work_scope(a,t)
 and coalesce(r.data->>'Trạng thái phê duyệt','')<>'ĐÃ PHÊ DUYỆT'
 and case public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'delete')
 when 'hospital' then true
 when 'team' then (cardinality(public.nk_managed_department_keys(a))>0
 and (nullif(public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận','')),'') is null or public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận',''))=any(public.nk_managed_department_keys(a)))
 and cardinality(coalesce(t.performers,'{}'::uuid[]))>0
 and not exists(select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) u(id)
 left join public.cx_people p on p.id=u.id where p.id is null or p.unit is distinct from a.unit or not coalesce(public.cx_key(p.department)=any(public.nk_managed_department_keys(a)),false)))
 or (t.kind='reminder' and (a.id=coalesce(t.source_creator_id,t.owner_id) or a.id=any(coalesce(t.performers,'{}'::uuid[]))))
 when 'self' then (a.id=coalesce(t.source_creator_id,t.owner_id) or (t.kind='reminder' and a.id=any(coalesce(t.performers,'{}'::uuid[]))))
 else false end,false)
 from public.ksnk_legacy_rows r where r.id=t.source_row and r.sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end
$function$
;
CREATE OR REPLACE FUNCTION public.nk_work_scope(a cx_people, t cx_threads)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
select coalesce(a.active,false) and a.unit='general' and t.units=array['general'] and
(t.kind='chat' or public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')<>'none') and
case when t.kind='chat'
then a.id=t.owner_id or a.id=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]))
else
 a.id=t.owner_id
 or a.id=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]))
 or public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')='hospital'
 or (
   public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')='team'
   and cardinality(public.nk_managed_department_keys(a))>0
   and (
     case when nullif(trim(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận')), '') is not null
       then cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận'))=any(public.nk_managed_department_keys(a))
       else cardinality(coalesce(t.performers,'{}'::uuid[]))>0
        and not exists(
          select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) u(id)
          left join cx_people p on p.id=u.id
          where p.id is null or p.unit is distinct from a.unit or
          not coalesce(cx_key(p.department)=any(public.nk_managed_department_keys(a)),false)
        )
     end
   )
 )
end
from (select 1) dummy left join public.ksnk_legacy_rows r on r.id=t.source_row
$function$
;
NOTIFY pgrst,'reload schema';



-- supabase/20261128_pho_khoa_nhieu_bo_phan.sql

ALTER TABLE public.cx_people DROP CONSTRAINT cx_people_managed_departments_limit;
ALTER TABLE public.cx_people ADD CONSTRAINT cx_people_managed_departments_valid CHECK (managed_departments IS NULL OR array_position(managed_departments,NULL) IS NULL);
CREATE OR REPLACE FUNCTION public.nk_managed_department_keys(p public.cx_people) RETURNS text[] LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT ARRAY(SELECT DISTINCT public.cx_key(d) FROM unnest(CASE WHEN p.position_policy='deputy' AND p.team_lead AND p.work_role_reviewed AND cardinality(p.managed_departments)>0 AND public.cx_key(p.managed_departments[1])=public.cx_key(p.team_department) THEN p.managed_departments ELSE ARRAY[coalesce(nullif(p.team_department,''),p.department)] END) d WHERE nullif(public.cx_key(d),'') IS NOT NULL)
$$;
REVOKE EXECUTE ON FUNCTION public.nk_managed_department_keys(public.cx_people) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nk_managed_department_keys(public.cx_people) TO service_role;
NOTIFY pgrst,'reload schema';



-- supabase/20261128_approved_task_completion.sql

CREATE OR REPLACE FUNCTION public.nk_work_decision(who uuid, work_id uuid, rid uuid, operation text, reviewer uuid, note text, expected text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare t cx_threads;a cx_people;mgr cx_people;r ksnk_legacy_rows;d jsonb;history jsonb;
 state text;new_state text;target uuid;targets uuid[];event jsonb;assigned text;
begin
 select * into t from cx_threads where id=work_id and kind in ('task','reminder') for update;
 if not found then return false;end if;
 select * into a from cx_people where id=who and active and unit='general';
 if not found or not nk_work_scope(a,t) or not(a.admin or a.work_edit or (operation='request' and coalesce(t.owner_id=who,false))) then return false;end if;
 select * into r from ksnk_legacy_rows where id=t.source_row and sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end for update;
 if not found then return false;end if;
 d=r.data;
 state=coalesce(nullif(d->>'Trạng thái phê duyệt',''),case when t.kind='task' then 'CHƯA XIN Ý KIẾN' else 'KHÔNG YÊU CẦU' end);
 if exists(select from nk_work_events where thread=t.id and sender=a.id and request_id=rid) then return true; end if;
 if state is distinct from expected or length(note)>2000 or rid is null then return false;end if;
 assigned=d->>'Tài khoản duyệt';
 if operation='request' then
  if not (coalesce(who=t.owner_id,false) or coalesce(who=any(t.performers),false)) or state in ('CHỜ PHÊ DUYỆT','ĐÃ PHÊ DUYỆT') or nullif(trim(note),'') is null then return false;end if;
  select * into mgr from cx_people where id=reviewer and active and unit='general' and id<>who and (admin or (can_approve_work and work_edit and (team_lead or legacy_operator))) and nk_work_scope(cx_people,t);
  if not found then return false;end if;
  new_state='CHỜ PHÊ DUYỆT';targets=array[mgr.id];
  d=d||jsonb_build_object('Người xin duyệt ID',who,'Tài khoản duyệt',mgr.id,'Người quản lý phê duyệt',mgr.name,'Mã người quản lý',mgr.staff_code,'Nội dung xin phê duyệt',note,'Thời gian xin phê duyệt',now());
 else
  if who=t.owner_id or who=any(t.performers) and who::text=d->>'Người xin duyệt ID' then return false;end if;
  if (a.admin or (a.can_approve_work and (a.legacy_operator or (a.work_role_reviewed and a.team_lead)) and (assigned=a.id::text or (assigned is null and nullif(a.staff_code,'')=d->>'Mã người quản lý')))) is not true then return false;end if;
  if operation='reopen' then
   if state<>'ĐÃ PHÊ DUYỆT' or nullif(trim(note),'') is null then return false;end if;
   new_state='YÊU CẦU BỔ SUNG';
  else
   if state<>'CHỜ PHÊ DUYỆT' or operation not in ('approve','supplement','reject') then return false;end if;
   if operation<>'approve' and nullif(trim(note),'') is null then return false;end if;
   new_state=case operation when 'approve' then 'ĐÃ PHÊ DUYỆT' when 'supplement' then 'YÊU CẦU BỔ SUNG' else 'TỪ CHỐI' end;
  end if;
  targets=array_append(t.performers,t.owner_id);
  d=d||jsonb_build_object('Phản hồi quản lý',note,'Ngày phê duyệt',now());
 end if;
 history=coalesce(nullif(d->>'Lịch sử phê duyệt',''),'[]')::jsonb;
 if jsonb_typeof(history)<>'array' then raise exception 'Lịch sử phê duyệt không hợp lệ';end if;
 if t.kind='task' and operation='approve' and new_state='ĐÃ PHÊ DUYỆT' then
 d=d||jsonb_build_object('Trạng thái NV','ĐÃ HOÀN THÀNH');end if;
 event=jsonb_build_object('action',operation,'status',new_state,'at',now(),'actor',a.id,'managerName',a.name,'opinion',note,'requestId',rid);
 perform set_config('ksnk.reopening',case when operation='reopen' then t.id::text else '' end,true);
 update ksnk_legacy_rows set data=d||jsonb_build_object('Trạng thái phê duyệt',new_state,'Lịch sử phê duyệt',(history||jsonb_build_array(event))::text) where id=r.id;
 foreach target in array targets loop
  if target is not null then insert into nk_work_events(thread,sender,recipient,request_id,kind,body) values(t.id,a.id,target,rid,new_state,left(note,180)) on conflict do nothing;end if;
 end loop;
 update nk_work_events set handled_at=coalesce(handled_at,now()),read_at=coalesce(read_at,now()) where thread=t.id and recipient=a.id and request_id<>rid and handled_at is null;
 return true;
end $function$
;
CREATE OR REPLACE FUNCTION public.nk_work_decision_v2(who uuid, work_id uuid, rid uuid, operation text, reviewer uuid, note text, expected text, expected_revision integer, evaluation text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare t public.cx_threads;a public.cx_people;m public.cx_people;r public.ksnk_legacy_rows;d jsonb;h jsonb;ctx jsonb;prior jsonb;event jsonb;
 st text;new_state text;v int;target uuid;recipients uuid[];old_reviewer uuid;old_requester uuid;assigned uuid;label text;event_kind text;message text;
begin
 if rid is null or operation not in ('request','approve','forward','consult','supplement','reject','reopen') or note is null or length(note)>2000 then return false;end if;
 note=trim(note);
 select * into t from public.cx_threads where id=work_id and kind in ('task','reminder') for update;
 if not found then return false;end if;
 select * into a from public.cx_people where id=who and active and unit='general';
 if not found then return false;end if;
 select * into r from public.ksnk_legacy_rows where id=t.source_row and sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end for update;
 if not found then return false;end if;
 ctx=public.nk_approval_context(who,work_id);
 if ctx is null then return false;end if;
 d=r.data;h=ctx->'history';st=ctx->>'status';v=(ctx->>'version')::int;
 select e into prior from jsonb_array_elements(h) e where e->>'requestId'=rid::text limit 1;
 if found then return coalesce(prior->>'actor'=who::text and prior->>'action'=operation and prior->>'opinion'=note and prior->>'inputReviewer'=coalesce(reviewer::text,'') and prior->>'evaluation'=coalesce(evaluation,''),false);end if;
 if st is distinct from expected or (ctx->>'revision')::int is distinct from expected_revision then return false;end if;
 select p.id into old_reviewer from public.cx_people p where p.id::text=d->>'Tài khoản duyệt';
 select p.id into old_requester from public.cx_people p where p.id::text=d->>'Người xin duyệt ID';
 if operation in ('request','forward','consult') then
 if note='' or reviewer is null or not exists(select 1 from jsonb_array_elements(ctx->'candidates') c where c->>'id'=reviewer::text) then return false;end if;
 if operation='request' and not (ctx->>'canSubmit')::boolean or operation<>'request' and not (ctx->>'canReview')::boolean then return false;end if;
 select * into m from public.cx_people where id=reviewer;
 assigned=reviewer;new_state='CHỜ PHÊ DUYỆT';
 d=d||jsonb_build_object('Người xin duyệt ID',who,'Tài khoản duyệt',assigned,'Người quản lý phê duyệt',m.name,'Mã người quản lý',m.staff_code,'Chức vụ phê duyệt',public.nk_approval_position(m),'Nội dung xin phê duyệt',note,'Thời gian xin phê duyệt',now(),'Phản hồi quản lý','','Ngày phê duyệt','');
 label=case operation when 'request' then 'XIN PHÊ DUYỆT' when 'forward' then 'ĐỒNG Ý VÀ TRÌNH CẤP TRÊN' else 'ĐÃ XEM XÉT VÀ XIN Ý KIẾN' end;
 else
 assigned=old_reviewer;
 if operation='reopen' then
 if not (ctx->>'canReopen')::boolean or note='' then return false;end if;
 new_state='YÊU CẦU BỔ SUNG';label='MỞ LẠI CÓ LÝ DO';v=v+1;
 else
 if not (ctx->>'canReview')::boolean then return false;end if;
 if operation in ('reject','supplement') and note='' then return false;end if;
 new_state=case operation when 'approve' then 'ĐÃ PHÊ DUYỆT' when 'supplement' then 'YÊU CẦU BỔ SUNG' else 'TỪ CHỐI' end;
 label=case operation when 'approve' then 'ĐÃ PHÊ DUYỆT' when 'supplement' then 'YÊU CẦU BỔ SUNG' else 'TỪ CHỐI PHÊ DUYỆT' end;
 end if;
 select * into m from public.cx_people where id=assigned;
 d=d||jsonb_build_object('Phản hồi quản lý',note,'Ngày phê duyệt',now());
 end if;
 if evaluation is not null then
 if operation not in ('approve','reject','supplement','forward','consult') or evaluation not in ('CHƯA BẮT ĐẦU','XUẤT SẮC','TỐT','KHÁ','CHƯA ĐẠT_LÀM LẠI','KÉM','QUÁ HẠN') then return false;end if;
 d=d||jsonb_build_object('Đánh giá quản lý',evaluation,'Đánh giá quản lý hiện tại',evaluation,'Người đánh giá hiện tại',a.name,'Thời gian đánh giá hiện tại',now());
 end if;
 if t.kind='task' and operation='approve' and new_state='ĐÃ PHÊ DUYỆT' then
 d=d||jsonb_build_object('Trạng thái NV','ĐÃ HOÀN THÀNH');end if;
 event=jsonb_build_object('action',operation,'status',new_state,'at',now(),'actor',who,'actorPosition',ctx->>'actorPosition','managerName',a.name,'reviewer',assigned,'reviewerPosition',public.nk_approval_position(m),'reviewerName',m.name,'opinion',note,'requestId',rid,'inputReviewer',coalesce(reviewer::text,''),'evaluation',coalesce(evaluation,''),'version',v);
 perform set_config('ksnk.reopening',t.id::text,true);
 update public.ksnk_legacy_rows set data=d||jsonb_build_object('Trạng thái phê duyệt',new_state,'Lịch sử phê duyệt',(h||jsonb_build_array(event))::text,'Phiên bản phê duyệt',v) where id=r.id;
 perform set_config('ksnk.reopening','',true);
 if old_reviewer is not null then
 update public.nk_work_events set handled_at=coalesce(handled_at,now()) where thread=t.id and recipient=old_reviewer and kind='CHỜ PHÊ DUYỆT' and handled_at is null;
 end if;
 recipients=case when operation='request' then array[assigned] else array_append(array_append(array_append(coalesce(t.performers,'{}'::uuid[]),coalesce(t.source_creator_id,t.owner_id)),old_requester),case when operation in ('forward','consult') then assigned else null end) end;
 for target in select distinct x from unnest(recipients) x where x is not null and x<>who loop
 if exists(select 1 from public.cx_people p where p.id=target and p.active and public.nk_work_scope(p,t)) then
 event_kind=case when new_state='CHỜ PHÊ DUYỆT' and target=assigned then 'CHỜ PHÊ DUYỆT' when operation in ('forward','consult') then label else new_state end;
 insert into public.nk_work_events(thread,sender,recipient,request_id,kind,body) values(t.id,who,target,rid,event_kind,left(note,180)) on conflict do nothing;
 end if;
 end loop;
 message=label||' · '||a.name||' — '||coalesce(ctx->>'actorPosition','')||case when operation in ('request','forward','consult') then E'\nĐến: '||m.name||' — '||coalesce(public.nk_approval_position(m),'') else '' end||E'\n'||note;
 perform public.cx_append(t.id,who,message,'[]'::jsonb,rid);
 return true;
end $function$
;



-- supabase/20261128_manager_evaluation_completion.sql

CREATE OR REPLACE FUNCTION public.nk_work_decision_v2(who uuid, work_id uuid, rid uuid, operation text, reviewer uuid, note text, expected text, expected_revision integer, evaluation text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare t public.cx_threads;a public.cx_people;m public.cx_people;r public.ksnk_legacy_rows;d jsonb;h jsonb;ctx jsonb;prior jsonb;event jsonb;
 st text;new_state text;v int;target uuid;recipients uuid[];old_reviewer uuid;old_requester uuid;assigned uuid;label text;event_kind text;message text;
begin
 if rid is null or operation not in ('request','approve','forward','consult','supplement','reject','reopen') or note is null or length(note)>2000 then return false;end if;
 note=trim(note);
 select * into t from public.cx_threads where id=work_id and kind in ('task','reminder') for update;
 if not found then return false;end if;
 select * into a from public.cx_people where id=who and active and unit='general';
 if not found then return false;end if;
 select * into r from public.ksnk_legacy_rows where id=t.source_row and sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end for update;
 if not found then return false;end if;
 ctx=public.nk_approval_context(who,work_id);
 if ctx is null then return false;end if;
 d=r.data;h=ctx->'history';st=ctx->>'status';v=(ctx->>'version')::int;
 select e into prior from jsonb_array_elements(h) e where e->>'requestId'=rid::text limit 1;
 if found then return coalesce(prior->>'actor'=who::text and prior->>'action'=operation and prior->>'opinion'=note and prior->>'inputReviewer'=coalesce(reviewer::text,'') and prior->>'evaluation'=coalesce(evaluation,''),false);end if;
 if st is distinct from expected or (ctx->>'revision')::int is distinct from expected_revision then return false;end if;
 select p.id into old_reviewer from public.cx_people p where p.id::text=d->>'Tài khoản duyệt';
 select p.id into old_requester from public.cx_people p where p.id::text=d->>'Người xin duyệt ID';
 if operation in ('request','forward','consult') then
 if note='' or reviewer is null or not exists(select 1 from jsonb_array_elements(ctx->'candidates') c where c->>'id'=reviewer::text) then return false;end if;
 if operation='request' and not (ctx->>'canSubmit')::boolean or operation<>'request' and not (ctx->>'canReview')::boolean then return false;end if;
 select * into m from public.cx_people where id=reviewer;
 assigned=reviewer;new_state='CHỜ PHÊ DUYỆT';
 d=d||jsonb_build_object('Người xin duyệt ID',who,'Tài khoản duyệt',assigned,'Người quản lý phê duyệt',m.name,'Mã người quản lý',m.staff_code,'Chức vụ phê duyệt',public.nk_approval_position(m),'Nội dung xin phê duyệt',note,'Thời gian xin phê duyệt',now(),'Phản hồi quản lý','','Ngày phê duyệt','');
 label=case operation when 'request' then 'XIN PHÊ DUYỆT' when 'forward' then 'ĐỒNG Ý VÀ TRÌNH CẤP TRÊN' else 'ĐÃ XEM XÉT VÀ XIN Ý KIẾN' end;
 else
 assigned=old_reviewer;
 if operation='reopen' then
 if not (ctx->>'canReopen')::boolean or note='' then return false;end if;
 new_state='YÊU CẦU BỔ SUNG';label='MỞ LẠI CÓ LÝ DO';v=v+1;
 else
 if not (ctx->>'canReview')::boolean then return false;end if;
 if operation in ('reject','supplement') and note='' then return false;end if;
 new_state=case operation when 'approve' then 'ĐÃ PHÊ DUYỆT' when 'supplement' then 'YÊU CẦU BỔ SUNG' else 'TỪ CHỐI' end;
 label=case operation when 'approve' then 'ĐÃ PHÊ DUYỆT' when 'supplement' then 'YÊU CẦU BỔ SUNG' else 'TỪ CHỐI PHÊ DUYỆT' end;
 end if;
 select * into m from public.cx_people where id=assigned;
 d=d||jsonb_build_object('Phản hồi quản lý',note,'Ngày phê duyệt',now());
 end if;
 if evaluation is not null then
 if operation not in ('approve','reject','supplement','forward','consult') or evaluation not in ('CHƯA BẮT ĐẦU','XUẤT SẮC','TỐT','KHÁ','CHƯA ĐẠT_LÀM LẠI','KÉM','QUÁ HẠN') then return false;end if;
 d=d||jsonb_build_object('Đánh giá quản lý',evaluation,'Đánh giá quản lý hiện tại',evaluation,'Người đánh giá hiện tại',a.name,'Thời gian đánh giá hiện tại',now());
 end if;
 if t.kind='task' and ((operation='approve' and new_state='ĐÃ PHÊ DUYỆT') or (operation in ('forward','consult') and evaluation in ('XUẤT SẮC','TỐT','KHÁ','TRUNG BÌNH','KÉM'))) then
 d=d||jsonb_build_object('Trạng thái NV','ĐÃ HOÀN THÀNH');end if;
 event=jsonb_build_object('action',operation,'status',new_state,'at',now(),'actor',who,'actorPosition',ctx->>'actorPosition','managerName',a.name,'reviewer',assigned,'reviewerPosition',public.nk_approval_position(m),'reviewerName',m.name,'opinion',note,'requestId',rid,'inputReviewer',coalesce(reviewer::text,''),'evaluation',coalesce(evaluation,''),'version',v);
 perform set_config('ksnk.reopening',t.id::text,true);
 update public.ksnk_legacy_rows set data=d||jsonb_build_object('Trạng thái phê duyệt',new_state,'Lịch sử phê duyệt',(h||jsonb_build_array(event))::text,'Phiên bản phê duyệt',v) where id=r.id;
 perform set_config('ksnk.reopening','',true);
 if old_reviewer is not null then
 update public.nk_work_events set handled_at=coalesce(handled_at,now()) where thread=t.id and recipient=old_reviewer and kind='CHỜ PHÊ DUYỆT' and handled_at is null;
 end if;
 recipients=case when operation='request' then array[assigned] else array_append(array_append(array_append(coalesce(t.performers,'{}'::uuid[]),coalesce(t.source_creator_id,t.owner_id)),old_requester),case when operation in ('forward','consult') then assigned else null end) end;
 for target in select distinct x from unnest(recipients) x where x is not null and x<>who loop
 if exists(select 1 from public.cx_people p where p.id=target and p.active and public.nk_work_scope(p,t)) then
 event_kind=case when new_state='CHỜ PHÊ DUYỆT' and target=assigned then 'CHỜ PHÊ DUYỆT' when operation in ('forward','consult') then label else new_state end;
 insert into public.nk_work_events(thread,sender,recipient,request_id,kind,body) values(t.id,who,target,rid,event_kind,left(note,180)) on conflict do nothing;
 end if;
 end loop;
 message=label||' · '||a.name||' — '||coalesce(ctx->>'actorPosition','')||case when operation in ('request','forward','consult') then E'\nĐến: '||m.name||' — '||coalesce(public.nk_approval_position(m),'') else '' end||E'\n'||note;
 perform public.cx_append(t.id,who,message,'[]'::jsonb,rid);
 return true;
end $function$
;



-- supabase/20261128_task_completion_invariant.sql

CREATE FUNCTION public.nk_task_effective_completion(d jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO public AS $function$
 SELECT coalesce(upper(trim(coalesce(nullif(d->>'Trạng thái phê duyệt',''),d->>'Trạng thái xin ý kiến','')))='ĐÃ PHÊ DUYỆT'
 OR (upper(trim(coalesce(nullif(d->>'Trạng thái phê duyệt',''),d->>'Trạng thái xin ý kiến',''))) NOT IN ('TỪ CHỐI','YÊU CẦU BỔ SUNG')
 AND upper(trim(coalesce(nullif(d->>'Đánh giá quản lý',''),nullif(d->>'Đánh giá quản lý hiện tại',''),d->>'Đánh giá',''))) IN ('XUẤT SẮC','TỐT','KHÁ','TRUNG BÌNH','KÉM'))
 OR upper(trim(coalesce(nullif(d->>'Trạng thái NV',''),nullif(d->>'Trạng thái nhân viên',''),d->>'Trạng thái',''))) IN ('ĐÃ HOÀN THÀNH','HOÀN THÀNH','ĐÃ XONG','HOÀN TẤT'),false);
$function$;
CREATE FUNCTION public.nk_task_completion_on_write() RETURNS trigger LANGUAGE plpgsql SET search_path TO public AS $function$
BEGIN
 IF NEW.sheet_name<>'GIAO VIỆC' OR public.cx_source_unit(NEW.data) IS DISTINCT FROM 'general' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  -- Historical locked rows are never altered by this trigger.
  IF OLD.data->>'Trạng thái phê duyệt'='ĐÃ PHÊ DUYỆT' THEN RETURN NEW; END IF;
 END IF;
 IF public.nk_task_effective_completion(NEW.data) THEN NEW.data=NEW.data||jsonb_build_object('Trạng thái NV','ĐÃ HOÀN THÀNH'); END IF;
 RETURN NEW;
END;
$function$;
CREATE TRIGGER zz_nk_task_completion_on_write BEFORE INSERT OR UPDATE OF data ON public.ksnk_legacy_rows FOR EACH ROW EXECUTE FUNCTION public.nk_task_completion_on_write();
CREATE OR REPLACE FUNCTION public.cx_due(who uuid, scope text)
 RETURNS TABLE(kind text, quantity bigint)
 LANGUAGE sql
 STABLE
AS $function$
 select t.kind,count(*) from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general' and t.units=array['general']
 where nk_work_scope(a,t) and (a.unit='company' or a.unit=any(t.units)) and (scope='all' or scope=any(t.units))
 and who=any(t.performers) and t.kind<>'chat' and t.status<>'Hoàn thành'
 and not (t.kind='task' and exists(select 1 from public.ksnk_legacy_rows r where r.id=t.source_row and r.sheet_name='GIAO VIỆC' and public.nk_task_effective_completion(r.data)))
 and t.due<=(now() at time zone 'Asia/Ho_Chi_Minh')::date group by t.kind
$function$
;
CREATE OR REPLACE FUNCTION public.nk_work_alerts(who uuid, filter_kind text, skip_rows integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
 with alerts as materialized (
 select t.id,t.kind,t.title,case when t.kind='task' and public.nk_task_effective_completion(r.data) then 'Hoàn thành' else t.status end as status,t.due,t.updated,t.performers,case when owner.admin and owner.staff_code is null then owner.username else owner.name end as sender,
 (now() at time zone 'Asia/Ho_Chi_Minh')::date as today,
 m.unread,m.preview,
 lower(coalesce(r.data->>'NHẮC HÀNG NGÀY',r.data->>'Nhắc hàng ngày','')) in ('có','true','1','x','yes') as daily
 from cx_threads t join cx_people a on a.id=who and a.active and a.unit='general'
 left join cx_people owner on owner.id=t.owner_id
 left join ksnk_legacy_rows r on r.id=t.source_row and t.kind in ('task','reminder')
 left join cx_reads seen on seen.thread=t.id and seen.person=who
 cross join lateral (
 select count(*) as unread,(array_agg(left(coalesce(nullif(body,''),'Ảnh / tài liệu'),180) order by seq desc))[1] as preview
 from cx_messages where (t.owner_id=who or who=any(t.performers||t.observers)) and thread=t.id and seq>coalesce(seen.seq,0) and sender is distinct from who
 ) m
 where t.units=array['general'] and t.kind in ('task','reminder')
 and nk_work_scope(a,t)
 ), eligible as (
 select * from alerts where unread>0 or (status<>'Hoàn thành' and
 (due<=today or (daily and due is null)))
 ), selected as (
 select * from eligible where filter_kind='all' or kind=filter_kind
 order by (due=today) desc nulls last,(unread>0) desc,updated desc,id
 limit 40 offset greatest(skip_rows,0)
 )
 select jsonb_build_object(
 'task',(select count(*) from eligible where kind='task'),
 'reminder',(select count(*) from eligible where kind='reminder'),
 'items',coalesce((select jsonb_agg(jsonb_build_object(
 'id',s.id,'kind',s.kind,'title',s.title,'status',s.status,'due',s.due,'sender',s.sender,
 'performers',(select string_agg(p.name,', ' order by u.ord) from unnest(s.performers) with ordinality u(id,ord) join cx_people p on p.id=u.id),
 'unread',s.unread,'preview',s.preview,'today',s.today,'daily',s.daily)
 order by (s.due=s.today) desc nulls last,(s.unread>0) desc,s.updated desc,s.id) from selected s),'[]'::jsonb))
$function$
;



-- supabase/20261128_hr_account_role_sync.sql
-- Preserve the account UUID and its individual grants. A new management
-- appointment is reviewed in the existing administrator account form.
create or replace function public.nk_sync_hr_account_role() returns trigger
language plpgsql set search_path=public as $$
declare
 employee public.cx_people;
 position_name text;
 expected_role text;
 previous_role text;
begin
 if new.sheet_name <> 'DM_NHANVIEN' or public.cx_source_unit(new.data) is distinct from 'general' then return new; end if;
 for employee in select p.* from public.cx_people p
  join public.cx_staff_catalog s on s.code=p.staff_code and s.unit=p.unit
  where s.source_id=new.id and s.copies=1 and p.active and not p.admin
  for update of p loop
  position_name:=public.nk_approval_position(employee);
  expected_role:=case position_name when 'Trưởng khoa' then 'chief' when 'Điều dưỡng trưởng' then 'head_nurse'
   when 'Phó khoa' then 'deputy' when 'Tổ trưởng' then 'team' else 'staff' end;
  previous_role:=coalesce(employee.position_policy,case when employee.legacy_operator then 'chief'
   when employee.team_lead then 'team' else 'staff' end);
  if expected_role<>previous_role then
   update public.cx_people set position_policy=null,legacy_operator=false,team_lead=false,
    team_department=null,managed_departments='{}',can_approve_work=false,work_role_reviewed=false,
    version=gen_random_uuid() where id=employee.id;
  elsif expected_role='team' and employee.team_department is distinct from employee.department
   and public.cx_key(old.data->>'Bộ phận') is distinct from public.cx_key(new.data->>'Bộ phận')
   and public.cx_key(employee.team_department)=public.cx_key(old.data->>'Bộ phận') then
   update public.cx_people set team_department=employee.department,version=gen_random_uuid() where id=employee.id;
  end if;
 end loop;
 return new;
end $$;
revoke all on function public.nk_sync_hr_account_role() from public,anon,authenticated;
drop trigger if exists zz_nk_hr_account_role on public.ksnk_legacy_rows;
create trigger zz_nk_hr_account_role after update of data on public.ksnk_legacy_rows for each row
 when (new.sheet_name='DM_NHANVIEN' and (old.data->>'Chức vụ',old.data->>'Chức danh',old.data->>'Bộ phận') is distinct from (new.data->>'Chức vụ',new.data->>'Chức danh',new.data->>'Bộ phận'))
 execute function public.nk_sync_hr_account_role();


-- supabase/20261128_unified_work_scope.sql
-- Active work must exist in the canonical KSNK source. Preserve orphan threads and message history.
CREATE OR REPLACE FUNCTION public.nk_work_scope(a cx_people, t cx_threads)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
select coalesce(a.active,false) and a.unit='general' and t.units=array['general'] and
(t.kind='chat' or (r.id is not null and r.sheet_name=case t.kind when 'task' then 'GIAO VIỆC' when 'reminder' then 'NHAC_VIEC_GHI_CHU' end and public.cx_source_unit(r.data)='general')) and
(t.kind='chat' or public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')<>'none') and
case when t.kind='chat'
then a.id=t.owner_id or a.id=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]))
else
 a.id=t.owner_id
 or a.id=any(coalesce(t.performers,'{}'::uuid[])||coalesce(t.observers,'{}'::uuid[]))
 or public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')='hospital'
 or (
   public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'view')='team'
   and cardinality(public.nk_managed_department_keys(a))>0
   and (
     case when nullif(trim(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận')), '') is not null
       then cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận'))=any(public.nk_managed_department_keys(a))
       else cardinality(coalesce(t.performers,'{}'::uuid[]))>0
        and not exists(
          select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) u(id)
          left join cx_people p on p.id=u.id
          where p.id is null or p.unit is distinct from a.unit or
          not coalesce(cx_key(p.department)=any(public.nk_managed_department_keys(a)),false)
        )
     end
   )
 )
end
from (select 1) dummy left join public.ksnk_legacy_rows r on r.id=t.source_row
$function$;


-- supabase/20261128_approval_hierarchy.sql
-- Professional hierarchy only; existing grants and history stay unchanged.
CREATE OR REPLACE FUNCTION public.nk_approval_rank(pos text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
 select case pos when 'Trưởng khoa' then 4 when 'Phó khoa' then 3 when 'Điều dưỡng trưởng' then 2 when 'Tổ trưởng' then 1 when 'Nhân viên' then 0 else -1 end
$function$;


-- supabase/20261128_work_observers.sql
-- Cross-team observers are not performers and do not inherit work edit privileges.
create or replace function public.nk_observer_has_edit(who uuid,work_id uuid) returns boolean language sql stable set search_path to 'public' as $$
 select coalesce(public.nk_work_feature_scope(a,case t.kind when 'task' then 'tasks' else 'reminders' end,'edit')<>'none' and
 (a.id=t.owner_id or a.id=any(t.performers) or (public.nk_work_feature_scope(a,case t.kind when 'task' then 'tasks' else 'reminders' end,'edit') in ('team','hospital') and public.nk_work_scope(a,jsonb_populate_record(t,jsonb_build_object('observers','[]'::jsonb))))),false)
 from public.cx_threads t join public.cx_people a on a.id=who and a.active and a.unit='general' where t.id=work_id and t.kind in ('task','reminder')
$$;
revoke execute on function public.nk_observer_has_edit(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nk_observer_has_edit(uuid,uuid) to service_role;
create or replace function public.nk_sync_work_observers() returns trigger language plpgsql set search_path to 'public' as $$
declare selected uuid[];
begin
 if not (new.data ? 'Người theo dõi ID') or (tg_op='UPDATE' and old.data->'Người theo dõi ID' is not distinct from new.data->'Người theo dõi ID') then return null;end if;
 if public.cx_source_unit(new.data) is distinct from 'general' then return null;end if;
 if jsonb_typeof(new.data->'Người theo dõi ID')<>'array' then raise exception 'Danh sách người theo dõi không hợp lệ';end if;
 select coalesce(array_agg(distinct p.id),'{}'::uuid[]) into selected from jsonb_array_elements_text(new.data->'Người theo dõi ID') x(id) join public.cx_people p on p.id::text=x.id and p.unit='general' and (p.active or p.pending_login);
 if cardinality(selected)<>jsonb_array_length(new.data->'Người theo dõi ID') then raise exception 'Người theo dõi không hợp lệ';end if;
 update public.cx_threads set observers=selected where source_row=new.id and kind in ('task','reminder') and units=array['general'];
 if not found then raise exception 'Không đồng bộ được người theo dõi';end if;
 return null;
end $$;
drop trigger if exists zzz_nk_sync_work_observers on public.ksnk_legacy_rows;
create trigger zzz_nk_sync_work_observers after insert or update of data on public.ksnk_legacy_rows for each row when (new.sheet_name in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU')) execute function public.nk_sync_work_observers();


-- supabase/20261128_delete_chat.sql
create or replace function public.nk_delete_chat(who uuid, chat_id uuid)
returns boolean language plpgsql set search_path = public as $$
begin
 perform 1 from cx_threads t join cx_people a on a.id = who
 where t.id = chat_id and t.kind = 'chat' and t.owner_id = who
 and a.active and a.unit = 'general' and t.units = array['general']
 for update of t;
 if not found then return false; end if;
 delete from nk_work_events where thread = chat_id;
 delete from cx_reads where thread = chat_id;
 delete from cx_messages where thread = chat_id;
 delete from cx_threads where id = chat_id;
 return true;
end $$;
revoke all on function public.nk_delete_chat(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nk_delete_chat(uuid,uuid) to service_role;


-- supabase/20261128_admin_delete_approved_task.sql
CREATE OR REPLACE FUNCTION public.nk_work_delete_allowed(a cx_people, t cx_threads)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
 select coalesce(a.active and a.unit='general' and t.units=array['general'] and
 t.kind in ('task','reminder') and public.nk_work_scope(a,t)
 and (upper(trim(coalesce(r.data->>'Trạng thái phê duyệt',''))) <> 'ĐÃ PHÊ DUYỆT'
      or (t.kind='task' and a.admin is true))
 and case public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'delete')
 when 'hospital' then true
 when 'team' then (cardinality(public.nk_managed_department_keys(a))>0
 and (nullif(public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận','')),'') is null or public.cx_key(coalesce(r.data->>'Bộ phận',r.data->>'Thuộc bộ phận',''))=any(public.nk_managed_department_keys(a)))
 and cardinality(coalesce(t.performers,'{}'::uuid[]))>0
 and not exists(select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) u(id)
 left join public.cx_people p on p.id=u.id where p.id is null or p.unit is distinct from a.unit or not coalesce(public.cx_key(p.department)=any(public.nk_managed_department_keys(a)),false)))
 or (t.kind='reminder' and (a.id=coalesce(t.source_creator_id,t.owner_id) or a.id=any(coalesce(t.performers,'{}'::uuid[]))))
 when 'self' then (a.id=coalesce(t.source_creator_id,t.owner_id) or (t.kind='reminder' and a.id=any(coalesce(t.performers,'{}'::uuid[]))))
 else false end,false)
 from public.ksnk_legacy_rows r where r.id=t.source_row and r.sheet_name=case when t.kind='task' then 'GIAO VIỆC' else 'NHAC_VIEC_GHI_CHU' end
$function$
;


-- supabase/20261128_audited_admin_delete_guard.sql
CREATE OR REPLACE FUNCTION public.nk_work_delete_v2(who uuid, work_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare t public.cx_threads;a public.cx_people;r public.ksnk_legacy_rows;
begin
 select * into t from public.cx_threads where id=work_id and kind in ('task','reminder') for update;
 if not found then return false;end if;
 select * into a from public.cx_people where id=who and active and unit='general';
 if not found then return false;end if;
 select * into r from public.ksnk_legacy_rows where id=t.source_row for update;
 if not found or not coalesce(public.nk_work_delete_allowed(a,t),false) then return false;end if;
 insert into public.nk_deleted_work_archive(source_id,thread_id,kind,deleted_by,source_snapshot,thread_snapshot)
 values(r.id,t.id,t.kind,who,to_jsonb(r),to_jsonb(t));
 update public.nk_work_events set handled_at=coalesce(handled_at,now()),read_at=coalesce(read_at,now()) where thread=t.id;
 if t.kind='task' and a.admin and r.data->>'Trạng thái phê duyệt'='ĐÃ PHÊ DUYỆT' then
  perform set_config('ksnk.admin_delete_task',t.id::text,true);
 end if;
 delete from public.ksnk_legacy_rows where id=r.id;
 perform set_config('ksnk.admin_delete_task','',true);
 return true;
end $function$
;
CREATE OR REPLACE FUNCTION public.nk_lock_approved_work()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
 if old.sheet_name in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') and old.data->>'Trạng thái phê duyệt'='ĐÃ PHÊ DUYỆT' then
  if tg_op='DELETE' then
   if old.sheet_name='GIAO VIỆC' and exists (
    select from public.nk_deleted_work_archive ar join public.cx_people a on a.id=ar.deleted_by
    where ar.source_id=old.id and ar.kind='task' and ar.thread_id::text=current_setting('ksnk.admin_delete_task',true)
      and ar.source_snapshot=to_jsonb(old) and a.admin and a.active and a.unit='general'
   ) then return old; end if;
   raise exception 'Hãy mở lại tác vụ đã phê duyệt trước khi hủy'; end if;
  if new.data is distinct from old.data and not exists(select from cx_threads where source_row=old.id and id::text=current_setting('ksnk.reopening',true)) then raise exception 'Hãy mở lại tác vụ đã phê duyệt trước khi sửa';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $function$
;


-- sql/20261130_personal_reminders_and_creator.sql
CREATE OR REPLACE FUNCTION public.nk_work_feature_scope(a cx_people, feature text, action text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with role_name as (
 select case when a.position_policy='deputy' and a.team_lead and a.work_role_reviewed and a.work_view then 'deputy' when a.position_policy='head_nurse' and a.legacy_operator and a.work_role_reviewed and a.work_view then 'head_nurse' when a.legacy_operator and a.work_view then 'chief'
             when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
             else 'staff' end r
), permissions as (
 select coalesce(case when a.admin then 'hospital' end,
   fp.grants #>> array[feature,action],
   rp.grants #>> array[feature,action],
   case when action='view' or action='history' or action='edit' then
    case when a.legacy_operator and a.work_view then 'hospital'
         when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
         when action='edit' then 'self' else 'self' end
   when action in ('create','delete') then
    case when a.legacy_operator and a.work_view and a.work_edit then 'hospital'
         when a.team_lead and a.work_role_reviewed and a.work_view and a.work_edit then 'team'
         when feature='reminders' and (action='delete' or action='create') and not (a.legacy_operator or a.team_lead) then 'self'
         else 'none' end else 'none' end) as requested,
 coalesce(case when a.admin then 'hospital' end,
   fp.grants #>> array[feature,'view'],
   rp.grants #>> array[feature,'view'],
   case when a.legacy_operator and a.work_view then 'hospital'
        when a.team_lead and a.work_role_reviewed and a.work_view then 'team'
        else 'self' end) as view_scope
 from role_name role
 left join public.nk_feature_permissions fp on fp.person=a.id
 left join public.nk_role_permission_defaults rp on rp.role=role.r
)
select case when requested not in ('none','self','team','hospital') then 'none'
            when requested='none' then 'none'
            when action='view' then requested
            when view_scope not in ('none','self','team','hospital') then 'none'
            when array_position(array['none','self','team','hospital'],requested)
              >array_position(array['none','self','team','hospital'],view_scope) then view_scope
            else requested end
from permissions
$function$;

CREATE OR REPLACE FUNCTION public.nk_create_work(sheet text, fields jsonb, who uuid)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public'
AS $function$
declare a cx_people%rowtype; chosen cx_people%rowtype; creator text; author_label text; author_key text; granted text; src bigint; n integer;
begin
 if sheet not in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') then raise exception 'Loại phiếu không hợp lệ'; end if;
 select * into strict a from cx_people where id=who and active and unit='general';
 granted:=public.nk_work_feature_scope(a,case when sheet='GIAO VIỆC' then 'tasks' else 'reminders' end,'create');
 if not (granted in ('team','hospital') or (sheet='NHAC_VIEC_GHI_CHU' and granted='self')) then raise exception 'Tài khoản chưa được cấp quyền thêm mới';end if;
 creator:=case when a.admin and a.staff_code is null then a.username else a.name end;
 chosen:=a;
 if nullif(fields->>'Người giao/nhắc ID','') is not null then
  select * into strict chosen from cx_people p where p.id=(fields->>'Người giao/nhắc ID')::uuid and p.active and p.unit='general'
  and p.work_view and p.work_edit and (p.legacy_operator or (p.team_lead and p.work_role_reviewed and (a.admin or a.legacy_operator or cx_key(a.department)=any(public.nk_managed_department_keys(p)))));
 end if;
 author_label:=case when chosen.admin and chosen.staff_code is null then chosen.username else chosen.name end;
 if sheet='NHAC_VIEC_GHI_CHU' and granted='self' then
  if a.staff_code is null or cx_key(coalesce(fields->>'NGƯỜI LIÊN QUAN','')) is distinct from cx_key(a.name) then raise exception 'Nhắc việc cá nhân chỉ được lập cho chính mình';end if;
  if coalesce(fields->'Người theo dõi ID','[]'::jsonb)<>'[]'::jsonb then raise exception 'Nhắc việc cá nhân không được phân công người theo dõi khác';end if;
 end if;
 if sheet='GIAO VIỆC' and nullif(trim(fields->>'Người thực hiện'),'') is null then raise exception 'Người thực hiện là bắt buộc trong Giao việc';end if;
 author_key:=case sheet when 'GIAO VIỆC' then 'Người giao việc' else 'NGƯỜI NHẮC' end;
 perform pg_advisory_xact_lock(hashtext(sheet));
 select coalesce(max(row_no),0)+1 into n from ksnk_legacy_rows where sheet_name=sheet;
 insert into nk_legacy_rows(sheet_name,row_no,legacy_id,data)
 values(sheet,n,coalesce(fields->>'ID',fields->>'MÃ NHẮC VIỆC',sheet||':'||n),fields||jsonb_build_object(author_key,author_label,'Người lập phiếu',creator,'Người lập phiếu ID',who,'Người giao/nhắc ID',chosen.id))
 returning id into src;
 update cx_threads set source_creator_id=who,owner_id=chosen.id where source_row=src;
 if not found then raise exception 'Không liên kết được người tạo với cuộc trao đổi';end if;
 return n;
end $function$;
REVOKE EXECUTE ON FUNCTION public.nk_create_work(text,jsonb,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nk_create_work(text,jsonb,uuid) TO service_role;

-- Chỉ máy chủ của ứng dụng được gọi các hàm nội bộ.
revoke execute on function public.nk_hr_lock_resigned_account(),
 public.nk_task_completion_on_write(), public.nk_task_effective_completion(jsonb),
 public.nk_sync_work_observers(), public.nk_lock_approved_work()
 from public, anon, authenticated;
grant execute on function public.nk_hr_lock_resigned_account(),
 public.nk_task_completion_on_write(), public.nk_task_effective_completion(jsonb),
 public.nk_sync_work_observers(), public.nk_lock_approved_work()
 to service_role;

-- PostgREST nhận thông báo sau khi giao dịch cài đặt thành công.
notify pgrst, 'reload schema';
commit;
-- Keep individual revocations and narrow deputy approval even if view is delegated across the hospital.
DO $patch$
DECLARE
 original text := pg_get_functiondef('public.nk_approval_scope(public.cx_people,text)'::regprocedure);
 marker text := $before$then case when grant_scope='team' or view_scope='team'$before$;
 replacement text := $after$then case when p.position_policy='deputy' or grant_scope='team' or view_scope='team'$after$;
BEGIN
 if strpos(original,replacement)>0 then return; end if;
 if strpos(original,marker)=0 then raise exception 'Unexpected approval policy';end if;
 execute replace(original,marker,replacement);
END
$patch$;

