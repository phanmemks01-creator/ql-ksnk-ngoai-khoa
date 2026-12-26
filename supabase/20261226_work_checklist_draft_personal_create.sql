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
         when role.r='staff' and action='create' and feature in ('tasks','reminders') then 'self'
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
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare a cx_people%rowtype; chosen cx_people%rowtype; creator text; author_label text; author_key text; granted text; src bigint; n integer;
begin
 if sheet not in ('GIAO VIỆC','NHAC_VIEC_GHI_CHU') then raise exception 'Loại phiếu không hợp lệ'; end if;
 select * into strict a from cx_people where id=who and active and unit='general';
 granted:=public.nk_work_feature_scope(a,case when sheet='GIAO VIỆC' then 'tasks' else 'reminders' end,'create');
 if granted not in ('self','team','hospital') then raise exception 'Tài khoản chưa được cấp quyền thêm mới';end if;
 creator:=case when a.admin and a.staff_code is null then a.username else a.name end;
 chosen:=a;
 if sheet='GIAO VIỆC' and granted<>'self' and nullif(fields->>'Người giao/nhắc ID','') is not null then
  select * into strict chosen from cx_people p where p.id=(fields->>'Người giao/nhắc ID')::uuid and p.active and p.unit='general'
  and p.work_view and p.work_edit and (p.legacy_operator or (p.team_lead and p.work_role_reviewed and (a.admin or a.legacy_operator or cx_key(a.department)=any(public.nk_managed_department_keys(p)))));
 end if;
 author_label:=case when chosen.admin and chosen.staff_code is null then chosen.username else chosen.name end;
 -- A self-scoped worker creates only personal work, never a manager's assessment or approval.
 if sheet='GIAO VIỆC' and granted='self' then
  if a.staff_code is null or nullif(trim(a.department),'') is null or cx_key(coalesce(fields->>'Người thực hiện','')) is distinct from cx_key(a.name) then raise exception 'Chỉ được tạo công việc cho chính mình';end if;
  if coalesce(fields->'Người theo dõi ID','[]'::jsonb)<>'[]'::jsonb then raise exception 'Không có quyền thêm người theo dõi vào Giao việc cá nhân';end if;
  fields:=fields||jsonb_build_object('Người thực hiện',a.name,'Phụ trách chính',a.name,'Bộ phận',a.department,'Thuộc bộ phận',a.department,'Đánh giá quản lý','CHƯA BẮT ĐẦU','Đánh giá quản lý hiện tại','CHƯA BẮT ĐẦU','Ghi chú quản lý','','Ý kiến quản lý','','Mã người quản lý','','Người quản lý phê duyệt','','Trạng thái phê duyệt','CHƯA XIN Ý KIẾN','Nội dung xin ý kiến quản lý','','Nội dung xin phê duyệt','','Thời gian xin ý kiến','','Phản hồi quản lý','','Ngày phê duyệt','','Trạng thái NV',case when cx_key(fields->>'Trạng thái NV')='dang lam' then 'ĐANG LÀM' else 'CHƯA BẮT ĐẦU' end);
 end if;
 -- Reminder uses verified actor; shared reminder recipients are validated by server API.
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

-- Save the task, thread and all draft items atomically; no checklist state is embedded in legacy rows.
create or replace function public.nk_create_work_with_checklist(p_sheet text,p_fields jsonb,p_actor uuid,p_items jsonb)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare n integer; t uuid; rec jsonb; pos integer:=0; v_group text; v_label text; v_id uuid; v_done boolean;
begin
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>200 then
  raise exception 'Danh sách kiểm tra không hợp lệ (tối đa 200 nội dung)';
 end if;
 -- Validate the entire checklist before creating any work.
 for rec in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(rec)<>'object' or coalesce(jsonb_typeof(rec->'id'),'')<>'string' or coalesce(jsonb_typeof(rec->'group_name'),'')<>'string' or coalesce(jsonb_typeof(rec->'label'),'')<>'string' or coalesce(jsonb_typeof(rec->'done'),'')<>'boolean' then raise exception 'Nội dung Checklist không hợp lệ';end if;
  v_id:=(rec->>'id')::uuid;v_group:=trim(rec->>'group_name');v_label:=trim(rec->>'label');
  if char_length(v_group) not between 1 and 180 or char_length(v_label) not between 1 and 1000 then raise exception 'Tên danh sách hoặc nội dung Checklist không hợp lệ';end if;
 end loop;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(p_items) x) <> jsonb_array_length(p_items) then raise exception 'Mã nội dung Checklist bị trùng';end if;
 n:=public.nk_create_work(p_sheet,p_fields,p_actor);
 select c.id into strict t from public.cx_threads c join public.ksnk_legacy_rows r on r.id=c.source_row where r.sheet_name=p_sheet and r.row_no=n and c.source_creator_id=p_actor and c.kind=case p_sheet when 'GIAO VIỆC' then 'task' else 'reminder' end;
 for rec in select value from jsonb_array_elements(p_items) loop
  v_id:=(rec->>'id')::uuid;v_done:=(rec->>'done')::boolean;
  insert into public.nk_work_checklist(id,thread,group_name,label,position,created_by,completed_by,completed_at)
   values(v_id,t,trim(rec->>'group_name'),trim(rec->>'label'),pos,p_actor,case when v_done then p_actor else null end,case when v_done then now() else null end);
  pos:=pos+1;
 end loop;
 return jsonb_build_object('row_no',n,'thread_id',t);
end $$;
revoke all on function public.nk_create_work_with_checklist(text,jsonb,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nk_create_work_with_checklist(text,jsonb,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
