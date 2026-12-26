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
 if not (granted in ('team','hospital') or (sheet='NHAC_VIEC_GHI_CHU' and granted='self')) then raise exception 'Tài khoản chưa được cấp quyền thêm mới';end if;
 creator:=case when a.admin and a.staff_code is null then a.username else a.name end;
 chosen:=a;
 if sheet='GIAO VIỆC' and nullif(fields->>'Người giao/nhắc ID','') is not null then
  select * into strict chosen from cx_people p where p.id=(fields->>'Người giao/nhắc ID')::uuid and p.active and p.unit='general'
  and p.work_view and p.work_edit and (p.legacy_operator or (p.team_lead and p.work_role_reviewed and (a.admin or a.legacy_operator or cx_key(a.department)=any(public.nk_managed_department_keys(p)))));
 end if;
 author_label:=case when chosen.admin and chosen.staff_code is null then chosen.username else chosen.name end;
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
