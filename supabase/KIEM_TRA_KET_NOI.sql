-- Ngoại khoa 115 · chạy trong SQL Editor của zypjsflgvspxsdgsltjp.
-- Chỉ đọc siêu dữ liệu, không hiển thị tài khoản, nội dung công việc hoặc khóa.
with required(name) as (
 values ('cx_people'),('cx_sessions'),('cx_attempts'),('cx_threads'),('cx_messages'),
        ('nk_legacy_rows'),('nk_feature_permissions'),('nk_role_permission_defaults'),
        ('nk_report_permissions')
), objects as (
 select name, to_regclass(format('public.%I',name)) object_id from required
), routines as (
 select to_regprocedure('public.cx_attempt(text)') as login_fn,
        to_regprocedure('public.nk_create_work(text,jsonb,uuid)') as work_fn
)
select current_database() as database_name,
 (select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind in ('r','p','v','m') and c.relname ~ '^(ksnk|cx|nk)_') as existing_ksnk_relations,
 (select array_agg(name order by name) from objects where object_id is null) as missing_relations,
 (select array_agg(name order by name) from objects where object_id is not null
     and not has_table_privilege('service_role',object_id,'select')) as missing_select,
 login_fn is not null as login_function,
 has_function_privilege('service_role',login_fn,'execute') as login_execute,
 work_fn is not null as work_function,
 (select count(*) from storage.buckets where id in ('connect-files','documents') and not public) as private_buckets
from routines;
