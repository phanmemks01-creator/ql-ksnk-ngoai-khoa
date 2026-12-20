const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const Pptx=require('pptxgenjs')
const JSZip=require('jszip')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,p)
const {hydrate,validate}=require('../lib/dynamic.ts')
const {sample}=require('../lib/team-script.ts')
const mod=require('node:module'),base=mod._load
const origin='https://ksnk.test'
const script='https://script.google.com/macros/s/abcdefghijklmnop/exec'
let admin=true,dept='Tổ mới',scope='team',active=true
const config={sources:[],templates:[{id:'initial',legacy:'linen',script:true,name:'Tập lệnh hiện có',source:'',code:'abc',html:'<p>Ví dụ</p>',enabled:false}]}
const versions=[{dept:'BP002',rev:1,config}]
const server={from(table){
 const q={select(){return q},eq(){return q},order(){return q},limit(){return q},contains(k,v){assert.equal(v.templates[0].legacy,'linen');return q},maybeSingle(){return {data:versions[0]}},single(){return {data:versions.at(-1)}},insert(row){assert.equal(table,'nk_report_versions');versions.push(structuredClone(row));return {error:null}}}
 if(table==='nk_legacy_rows')q.data=[{legacy_id:'BP002',data:{'Tên bộ phận':'Tổ mới','Trạng thái':active?'Hoạt động':'Ngừng'}}]
 return q
}}
mod._load=function(id,...args){
 if(id.endsWith('/auth'))return {actor:async()=>({admin,id:'viewer',department:dept}),db:()=>server}
 if(id.endsWith('/feature-permissions'))return {...base.apply(this,[id,...args]),featureScope:async()=>scope}
 return base.apply(this,[id,...args])
}
const {GET,POST}=require('../app/api/report/scripts/route.ts')
const read=(edit=true)=>GET(new Request(origin+'/api/report/scripts?key=linen'+(edit?'&config=1':'')))
const write=(v)=>POST(new Request(origin+'/api/report/scripts',{method:'POST',headers:{origin},body:JSON.stringify({...v,key:'linen'})}))
async function run(){
 const first=await (await read()).json()
 assert.equal(first.config.code,'abc')
 first.config.url=script;first.config.enabled=true
 assert.equal((await write(first)).status,200)
 assert.equal((await write(first)).status,409)
 assert.equal(versions.length,2)
 assert.equal(versions[0].config.templates[0].enabled,false)
 const c=hydrate(versions[1].config)
 assert.equal(c.templates[0].url,script)
 assert.equal(c.sources.length,1)
 assert.equal(c.templates[0].source,c.sources[0].id)
 c.templates[0].code='new code';validate(c)
 versions.push({dept:'BP002',rev:3,config:c})
 assert.equal((await (await read()).json()).config.code,'new code')
 admin=false
 assert.equal((await read()).status,403)
 assert.deepEqual(await (await read(false)).json(),{url:script})
 assert.equal((await write(first)).status,403)
 dept='Không cùng tổ';assert.equal((await read(false)).status,403)
 active=false;admin=true;assert.equal((await read()).status,403)
 const item=sample('BP123','')
 new (require('vm').Script)(item.code)
 assert.ok(item.html.includes('BP123'))
 console.log('PASS common script history, old/new clients, stale revision, scope, disabled team and new team')
}
run().catch(e=>{console.error(e);process.exitCode=1})
