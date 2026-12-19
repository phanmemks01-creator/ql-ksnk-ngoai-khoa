import {PGlite} from '@electric-sql/pglite';
import {loginTables,workTables} from '../lib/readiness.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {hash,compare} from 'bcryptjs';
const sql=readFileSync("supabase/CAI_DAT.sql","utf8");
const {pgcrypto}=await import('@electric-sql/pglite/contrib/pgcrypto');
const pg=new PGlite({extensions:{pgcrypto}});
try {
await pg.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema storage; create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);");
await pg.exec(sql);
assert.deepEqual( (await pg.query("select count(*)::int tables, count(*) filter(where rowsecurity)::int rls from pg_tables where schemaname='public'")).rows[0],{tables:22,rls:22});
assert.deepEqual((await pg.query("select id from storage.buckets where not public order by id")).rows,[{id:'connect-files'},{id:'documents'}]);
assert.deepEqual((await pg.query("select proname from pg_proc where pronamespace='public'::regnamespace and (proname like 'cx_%' or proname like 'nk_%') and has_function_privilege('anon',oid,'EXECUTE')")).rows,[]);
await pg.exec('set role service_role');
const probe=await pg.query("select cx_attempt('probe') hits"); assert.equal(probe.rows[0].hits,1)
const value=randomUUID();
const account=(await pg.query("insert into cx_people(username,name,unit,admin,credential) values('test-admin','KSNK test','general',true,$1) returning id,version,credential",[await hash(value,12)])).rows[0];
assert.ok(await compare(value,account.credential))
await pg.query("insert into cx_sessions(token,person,version,expires) values('test-only',$1,$2,now()+interval '12 hours')",[account.id,account.version]);
assert.equal((await pg.query("select count(*)::int as n from cx_sessions s join cx_people p on s.person=p.id and s.version=p.version where p.unit='general' and p.active and s.expires>now()")).rows[0].n,1)
console.log("PASS login throttle, admin creation, password comparison and session");
for(const [name,fields] of Object.entries({...loginTables,...workTables})){
  await pg.query('select '+fields+' from '+name+' limit 0')
}
console.log("PASS all login and work tables")
const staff = {'Mã NV':'nv01','Họ và tên':'Nhân viên thử','Bộ phận':'Đồ vải',unitId:'general','Chức vụ':'Nhân viên','Trạng thái':'Đang làm việc'};
await pg.query("insert into nk_legacy_rows(sheet_name,row_no,legacy_id,data) values('DM_NHANVIEN',1,'nv01',$1)",[JSON.stringify(staff)]);
await pg.query("insert into cx_people(username,name,unit,staff_code,credential) values('test-staff','Nhân viên thử','general','nv01',$1) on conflict(unit,staff_code) where staff_code is not null do update set active=true,pending_login=false,credential=excluded.credential",[await hash(randomUUID(),8)]);
const staffID=(await pg.query("select id from cx_people where staff_code='nv01'")).rows[0].id;
const assignments=[
 ['GIAO VIỆC', {'Tiêu đề công việc':'Kiểm tra','Người thực hiện':staff['Họ và tên'],'Mã NV':'nv01',unitId:'general','ID':'cv1','Bộ phận':'Đồ vải'}],
 ['NHAC_VIEC_GHI_CHU',{'TIÊU ĐỀ NHẮC VIỆC':'Nhắc thử','NGƯỜI LIÊN QUAN':staff['Họ và tên'],unitId:'general','MÃ NHẮC VIỆC':'nv1'}]
];
for (const [sheet,record] of assignments) {
 const seq=await pg.query("select nk_create_work($1,$2,$3) n",[sheet,JSON.stringify(record),account.id]);
 assert.equal(seq.rows[0].n,1);
 const row=(await pg.query("select t.id,t.owner_id,t.performers,t.units from cx_threads t join nk_legacy_rows r on t.source_row=r.id where r.sheet_name=$1 and r.row_no=1",[sheet])).rows[0];
 assert.equal(row.owner_id,account.id);
 assert.deepEqual(row.units,['general']);
 assert.ok(row.performers.includes(staffID));
 assert.equal((await pg.query("select nk_check_work($1,$2) allowed",[staffID,row.id])).rows[0].allowed,true);
 const rid=randomUUID();
 for(let i=0;i<2;i++)await pg.query("select cx_append($1,$2,'Đã kiểm tra','[]'::jsonb,$3)",[row.id,staffID,rid]);
 assert.equal((await pg.query("select count(*)::int n from cx_messages where request_id=$1",[rid])).rows[0].n,1);
 console.log("PASS",sheet,"assignment, reload, chat and duplicate prevention");
}
await pg.query("update nk_legacy_rows set data=data||$1::jsonb where sheet_name='DM_NHANVIEN' and row_no=1",[JSON.stringify({'Trạng thái':'Đã nghỉ việc'})]);
assert.equal((await pg.query("select active from cx_people where id=$1",[staffID])).rows[0].active,false);
console.log('PASS inactive staff lock');

await pg.exec('reset role');
try{await pg.exec(sql); throw Error('guard not applied')} catch(err){assert.match(err.message,/đã có hệ thống KSNK/);await pg.exec('rollback;')}
console.log('PASS repeat installation guard');
} finally { await pg.close() }