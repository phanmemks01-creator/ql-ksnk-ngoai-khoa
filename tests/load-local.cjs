// Next.js production build, synthetic identities and in-process PostgREST fixture.
// No requests to hosted services. Start with node tests/load-local.cjs [serve].
const {createServer}=require('node:http')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
process.env.SUPABASE_SERVICE_ROLE_KEY='fake-offline-key'
process.env.NODE_ENV='production'
process.env.NEXT_TELEMETRY_DISABLED='1'
const identities=new Map(),n=Number(process.env.TEST_USERS||24)
const tokens=Array.from({length:n},(_,i)=>{
 const token=String(i+1).padStart(64,'0')
 identities.set(createHash('sha256').update(token).digest('hex'),'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
 return token
})
const send=global.fetch
global.fetch=async (input,options)=>{
 const url=new URL(input.url||input)
 if(url.hostname==='127.0.0.1')return send(input,options)
 assert.ok(url.hostname.endsWith('.supabase.co'))
 const lookup=k=>url.searchParams.get(k)?.slice(3)
 const id=lookup('id'),table=url.pathname.split('/').pop()
 if(table==='ksnk_evidence'){
  assert.equal(url.searchParams.get('legacy_id'),'in.(A,B)')
  assert.ok(!url.searchParams.get('select').includes('storage_path'))
  const start=Number(url.searchParams.get('offset')||0)
  return Response.json(Array.from({length:start?1:200},(_,i)=>({legacy_id:'A',id:String(start+i)})),{headers:{'content-range':start?'200-200/201':'0-199/201'}})
 }
 const person=identities.get(lookup('token'))
 const result=table==='cx_sessions'?(person?[{person,version:'1',account:{id:person,active:true,unit:'general',name:'Test',username:'test',admin:true,work_view:true,work_edit:true,legacy_operator:true,version:'1'}}]:[]):
 table==='cx_people'?[{id:id||[...identities.values()][0],active:true,unit:'general',name:'Test',username:'test',admin:true,work_view:true,work_edit:true,legacy_operator:true,version:'1'}]:
 table==='cx_notification'?null:[]
 return Response.json(result)
}
const app=require('next')({dev:false,hostname:'127.0.0.1',port:3187})
app.prepare().then(()=>{
 const server=createServer(app.getRequestHandler())
 server.listen(3187,'127.0.0.1',async()=>{
  console.log('ready')
  if(process.argv[2]==='serve')return
  try{
   const round=async(action,kind)=>Promise.all(tokens.map(async t=>{
    const response=await send('http://127.0.0.1:3187/api/connect',{method:'POST',headers:{cookie:'ksnk_session='+t,'content-type':'application/json'},body:JSON.stringify({action,kind,offset:0})})
    assert.equal(response.status,200)
    const data=await response.json()
    if(action==='me')assert.equal(data.me.id,identities.get(createHash('sha256').update(t).digest('hex')))
   }))
   await round('me')
   const list=(token,refs)=>send('http://127.0.0.1:3187/api/evidence',{method:'POST',headers:{cookie:'ksnk_session='+token,'content-type':'application/json'},body:JSON.stringify({action:'listBatch',module:'tasks',refs})})
   assert.equal((await list('x',['A'])).status,401)
   assert.equal((await list(tokens[0],['(bad)'])).status,400)
   const evidence=await (await list(tokens[0],['A','B'])).json()
   assert.equal(evidence.items[0].files.length,201)
   assert.equal(evidence.items[1].files.length,0)
   console.log('PASS authenticated batch, pagination, invalid references and anonymous rejection')
   for(const mode of ['legacy','event','combined']){
    const start=process.cpuUsage(),ts=performance.now()
    let calls=0
    for(let sec=0;sec<60;sec++){
     if(!sec&&mode==='combined'){await round('inbox');calls+=n}else if(!sec||mode==='legacy'&&sec%12===0){await round('counts');await round('approvalEvents');calls+=2*n}
     if(!sec&&mode==='combined'){await round('workStart');calls+=n}else if(!sec||mode==='legacy'&&sec%16===0){await round('workRows','task');await round('workRows','reminder');calls+=2*n}
    }
    const cpu=process.cpuUsage(start)
    console.log({mode,n,calls,cpuMs:Math.round((cpu.user+cpu.system)/1000),elapsedMs:Math.round(performance.now()-ts)})
   }
   process.exit(0)
  }catch(e){console.error(e);process.exit(1)}
 })
})
