create table if not exists public.nk_work_checklist (
 id uuid primary key default gen_random_uuid(),
 thread uuid not null references public.cx_threads(id) on delete cascade,
 group_name text not null default 'Danh sách kiểm tra #1' check (char_length(group_name) between 1 and 180),
 label text not null check (char_length(label) between 1 and 1000),
 position integer not null default 0,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 completed_by uuid,
 completed_at timestamptz,
 constraint nk_checklist_completion_pair check ((completed_by is null) = (completed_at is null))
);
create index if not exists nk_work_checklist_thread_idx on public.nk_work_checklist(thread,position,id);
alter table public.nk_work_checklist enable row level security;
revoke all on public.nk_work_checklist from public, anon, authenticated;
grant select,insert,update,delete on public.nk_work_checklist to service_role;

-- All calls are service-side; the caller supplies the verified session actor.
create or replace function public.nk_work_checklist_action(
 p_actor uuid, p_thread uuid, p_op text, p_item uuid default null,
 p_group text default null, p_label text default null, p_done boolean default null
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
 a public.cx_people;
 t public.cx_threads;
 source_data jsonb;
 edit_scope text;
 can_edit boolean;
 participant boolean;
 team_match boolean;
 result_row public.nk_work_checklist;
 result_items jsonb;
begin
 select * into a from public.cx_people where id=p_actor;
 if p_op='list' then
  select * into t from public.cx_threads where id=p_thread;
 else
  select * into t from public.cx_threads where id=p_thread;
 end if;
 if a.id is null or t.id is null or t.kind not in ('task','reminder')
    or not coalesce(public.nk_work_scope(a,t),false) then
  return jsonb_build_object('error','Tác vụ ngoài phạm vi được phép.', 'status',403);
 end if;
 if p_op='list' then
  select data into source_data from public.ksnk_legacy_rows where id=t.source_row;
 else
  select data into source_data from public.ksnk_legacy_rows where id=t.source_row for update;
 end if;
 if not coalesce(public.nk_check_work(p_actor,p_thread),false) then return jsonb_build_object('error','Tác vụ ngoài phạm vi được phép.', 'status',403); end if;
 if source_data is null then return jsonb_build_object('error','Không tìm thấy tác vụ.', 'status',404); end if;
 edit_scope:=public.nk_work_feature_scope(a,case when t.kind='task' then 'tasks' else 'reminders' end,'edit');
 participant:=coalesce(t.owner_id=a.id,false) or a.id=any(coalesce(t.performers,'{}'::uuid[]));
 team_match:=case when nullif(trim(coalesce(source_data->>'Bộ phận',source_data->>'Thuộc bộ phận')),'') is not null
  then coalesce(public.cx_key(coalesce(source_data->>'Bộ phận',source_data->>'Thuộc bộ phận'))=any(public.nk_managed_department_keys(a)),false)
  else cardinality(coalesce(t.performers,'{}'::uuid[]))>0 and not exists(
   select 1 from unnest(coalesce(t.performers,'{}'::uuid[])) u(id)
   left join public.cx_people p on p.id=u.id
   where p.id is null or p.unit is distinct from a.unit or not coalesce(public.cx_key(p.department)=any(public.nk_managed_department_keys(a)),false)
  ) end;
 can_edit:=coalesce(edit_scope in ('self','team','hospital') and (participant or edit_scope='hospital' or (edit_scope='team' and team_match))
  and coalesce(public.cx_key(coalesce(source_data->>'Trạng thái phê duyệt','')),'')<>'da phe duyet',false);
 if p_op='list' then
  select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('completed_name',p.name) order by c.position,c.id),'[]'::jsonb)
   into result_items from public.nk_work_checklist c left join public.cx_people p on p.id=c.completed_by where c.thread=p_thread;
  return jsonb_build_object('items',result_items,'canEdit',can_edit);
 end if;
 if not can_edit then return jsonb_build_object('error','Chỉ có quyền xem hoặc tác vụ đã khóa.', 'status',403); end if;
 if p_item is null then return jsonb_build_object('error','Thiếu mã nội dung.', 'status',400); end if;
 if p_op in ('add','edit') and (
   p_group is null or char_length(trim(p_group)) not between 1 and 180 or
   p_label is null or char_length(trim(p_label)) not between 1 and 1000
 ) then return jsonb_build_object('error','Tên danh sách hoặc nội dung không hợp lệ.', 'status',400); end if;
 if p_op='add' then
  select * into result_row from public.nk_work_checklist where id=p_item and thread=p_thread;
  if result_row.id is null then
   if (select count(*) from public.nk_work_checklist where thread=p_thread)>=200
   then return jsonb_build_object('error','Tối đa 200 nội dung cho một tác vụ.', 'status',400); end if;
   insert into public.nk_work_checklist(id,thread,group_name,label,position,created_by)
   values(p_item,p_thread,trim(p_group),trim(p_label),
    coalesce((select max(position)+1 from public.nk_work_checklist where thread=p_thread),0),p_actor)
   on conflict(id) do nothing returning * into result_row;
  end if;
 elsif p_op='edit' then
  update public.nk_work_checklist set group_name=trim(p_group),label=trim(p_label)
   where id=p_item and thread=p_thread returning * into result_row;
 elsif p_op='toggle' and p_done is not null then
  update public.nk_work_checklist set
   completed_by=case when p_done then coalesce(completed_by,p_actor) else null end,
   completed_at=case when p_done then coalesce(completed_at,now()) else null end
   where id=p_item and thread=p_thread returning * into result_row;
 elsif p_op='delete' then
  delete from public.nk_work_checklist where id=p_item and thread=p_thread returning * into result_row;
 else return jsonb_build_object('error','Thao tác không hợp lệ.', 'status',400);
 end if;
 if result_row.id is null then return jsonb_build_object('error','Không tìm thấy nội dung trong tác vụ.', 'status',404); end if;
 return jsonb_build_object('item',to_jsonb(result_row)||jsonb_build_object('completed_name',
 (select name from public.cx_people where id=result_row.completed_by)), 'canEdit',can_edit);
end $$;
revoke all on function public.nk_work_checklist_action(uuid,uuid,text,uuid,text,text,boolean) from public, anon, authenticated;
grant execute on function public.nk_work_checklist_action(uuid,uuid,text,uuid,text,text,boolean) to service_role;
notify pgrst, 'reload schema';
