import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
try{
 await db.exec(`create role anon; create role authenticated; create role service_role;
 create table ksnk_legacy_rows(id bigint generated always as identity,row_no integer,sheet_name text,legacy_id text,data jsonb);
 grant select on ksnk_legacy_rows to service_role;
 insert into ksnk_legacy_rows(row_no,sheet_name,data)
 select i,'CT_PHIEU_GIAMSAT',jsonb_build_object('Mã phiếu','A') from generate_series(1,1002)i;
 insert into ksnk_legacy_rows(row_no,sheet_name,data) values
 (1003,'CT_PHIEU_GIAMSAT','{"Mã phiếu":"B"}'),
 (1004,'CT_PHIEU_GIAMSAT','{"Form ID":"A"}'),
 (1,'PHIEU_GIAMSAT','{"Ngày giám sát":"2026-12-01"}'),
 (2,'PHIEU_GIAMSAT','{"Ngày giám sát":"2026-11-30"}'),
 (3,'PHIEU_GIAMSAT','{"Ngày giám sát":"01/12/2026"}'),
 (4,'DM_NHANVIEN','{}');`)
 await db.exec(readFileSync('supabase/20261219_checklist_read.sql','utf8'))
 assert.equal((await db.query("select count(*) n from pg_proc where proname='nk_checklist_page_v1' and (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute'))")).rows[0].n,0)
 await db.exec('set role service_role')
 const ids=async args=>(await db.query('select row_no from nk_checklist_page_v1('+args+')')).rows.map(x=>x.row_no)
 assert.equal((await ids("true,null,null,null,array['A']")).length,1000)
 assert.deepEqual(await ids("true,1000,null,null,array['A']"),[1001,1002,1004])
 assert.deepEqual(await ids("false,null,'2026-12-01','2026-12-01',null"),[1,3])
 console.log('PASS SQL page, legacy fallbacks, grants')
}finally{await db.close()}
