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
