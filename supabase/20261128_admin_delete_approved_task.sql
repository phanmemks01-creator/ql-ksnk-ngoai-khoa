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
