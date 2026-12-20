-- Independent Preview storage. Existing settings remain authoritative for the old application.
create table public.nk_report_backup_20261220 as
 select now() backed_up, r.* from public.nk_legacy_rows r
 where sheet_name in ('DM_BOPHAN','CAI_DAT_HE_THONG','CAI_DAT_SCRIPT_TO_NGOAI_KHOA','NGUON_BAO_CAO_NGOAI_KHOA');
alter table public.nk_report_backup_20261220 enable row level security;
revoke all on public.nk_report_backup_20261220 from public,anon,authenticated,service_role;
create table public.nk_report_versions (
 dept text not null, rev integer not null check(rev>0), author text not null,
 created_at timestamptz not null default now(), config jsonb not null,
 primary key(dept,rev)
);
alter table public.nk_report_versions enable row level security;
revoke all on public.nk_report_versions from public,anon,authenticated,service_role;
grant select,insert on public.nk_report_versions to service_role;
do $$
declare r record; cfg jsonb; sys jsonb; src jsonb; tmpl jsonb; sheet text;
begin
 select data into strict sys from public.nk_report_backup_20261220 where sheet_name='CAI_DAT_HE_THONG' and row_no=1;
 for r in select * from (values ('BP005','cssd'),('BP002','linen'),('BP008','vsmt'),('BP004','monitor')) as m(id,oldkey) loop
 perform 1 from public.nk_report_backup_20261220 where sheet_name='DM_BOPHAN' and legacy_id=r.id;
 if not found then raise exception 'Missing department';end if;
 select data->'config' into strict cfg from public.nk_report_backup_20261220 where sheet_name='CAI_DAT_SCRIPT_TO_NGOAI_KHOA' and legacy_id=r.oldkey;
 sheet:=cfg->>'sheet';
 src:='[]';
 if r.oldkey='cssd' then
 if split_part(sheet,'/',6)<>split_part(sys->>'BC_CSSD_SOURCE_URL','/',6) then raise exception 'Conflicting sources';end if;
 src:=jsonb_build_array(jsonb_build_object('id','primary','name','Dụng cụ','kind','sheet','sheet',sheet,'tab',sys->>'BC_CSSD_SOURCE_SHEET','date','Ngày'));
 end if;
 tmpl:=jsonb_build_object('id','initial','name','Tập lệnh hiện có','source',case when r.oldkey='cssd' then 'primary' else '' end,'script',true,'legacy',r.oldkey,'enabled',cfg->'enabled','code',cfg->>'code','html',cfg->>'html','url',cfg->>'url');
 if r.oldkey='cssd' then
 tmpl:=jsonb_build_array(jsonb_build_object('id','volume','name','Khối lượng xử lý','source','primary','unit','bộ','target',(sys->>'BC_CSSD_TARGET_PER_DAY')::numeric,'enabled',true,'metric','count'),tmpl);
 else tmpl:=jsonb_build_array(tmpl); end if;
 insert into public.nk_report_versions values(r.id,1,'migration',now(),jsonb_build_object('sources',src,'templates',tmpl));
 end loop;
end $$;
