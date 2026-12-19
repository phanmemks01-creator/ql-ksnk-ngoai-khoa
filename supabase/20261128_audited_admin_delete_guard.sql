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
