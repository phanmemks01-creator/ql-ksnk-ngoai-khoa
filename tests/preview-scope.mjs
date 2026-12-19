import {PGlite} from '@electric-sql/pglite'
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const pg=new PGlite({extensions:{pgcrypto}})
try{
 await pg.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create publication supabase_realtime;`)
 for(const file of ['CAI_DAT','preview_ngoai','resource_workspace'])await pg.exec(readFileSync('supabase/'+file+'.sql','utf8'))
 const [a,b,c]=(await pg.query("insert into cx_people(username,name,unit,credential,pending_login) select 'test'||n,'Test','general','none',false from generate_series(1,3)n returning id")).rows.map(r=>r.id)
 await pg.exec(`insert into auth.users select id from cx_people;
 insert into nk_identity select id,id from cx_people;
 insert into cx_threads(id,kind,title,owner_id,performers,observers,units) values(gen_random_uuid(),'task','test','${a}','{${b}}','{}','{general}');
 insert into nk_resources(owner,kind,title,detail,starts,guests) values('${a}','document','test','https://example.org',now(),'{${b}}');`)
 for(const [i,id] of [a,b,c].entries()){
  await pg.exec(`set role authenticated;set test.uid='${id}'`)
  assert.deepEqual((await pg.query('select person from nk_signal')).rows,i===2?[]:[{person:id}])
  await assert.rejects(pg.query('select * from nk_resources'))
  await assert.rejects(pg.query('select * from nk_identity'))
  await pg.exec('reset role;set role service_role')
  assert.equal((await pg.query("select * from nk_resource_page($1,'document',0)",[id])).rows.length,i===2?0:1)
  await pg.exec('reset role')
 }
 const feed=async(id,trash=false)=>(await pg.query("select * from nk_resource_feed($1,'document',$2,'test','',null,null,0)",[id,trash])).rows
 assert.equal((await feed(b)).length,1)
 assert.equal((await feed(c)).length,0)
 await pg.exec('update nk_resources set archived=now() where rev=1')
 assert.equal((await feed(b)).length,0)
 assert.equal((await feed(b,true)).length,0)
 assert.equal((await feed(a,true))[0].rev,2)
 assert.equal((await pg.query('update nk_resources set archived=null where rev=1 returning id')).rows.length,0)
 await pg.exec('update nk_resources set archived=null where rev=2')
 assert.equal((await feed(b))[0].rev,3)
 assert.equal((await pg.query('select * from nk_resource_log')).rows.length,2)
 await pg.exec("set role authenticated")
 await assert.rejects(pg.query('select * from nk_resource_log'))
 await assert.rejects(pg.query("select * from nk_resource_feed(null,'document',false,'','',null,null,0)"))
 await pg.exec('reset role')
 await pg.exec(`update cx_people set active=false where id='${b}';set role authenticated;set test.uid='${b}'`)
 assert.equal((await pg.query('select * from nk_signal')).rows.length,0)
 console.log('PASS SQL: owner, guest, outsider, disabled, RLS, private documents')
}finally{await pg.close()}
