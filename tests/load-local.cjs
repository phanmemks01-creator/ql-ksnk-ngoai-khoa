// Next.js production build, synthetic identities and in-process PostgREST fixture.
// No requests to hosted services. Start with node tests/load-local.cjs [serve].
const {createServer}=require('node:http')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
process.env.SUPABASE_SERVICE_ROLE_KEY='fake-offline-key'
process.env.NODE_ENV='production'
process.env.NEXT_TELEMETRY_DISABLED='1'
const identities=new Map(),n=24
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
 const result=table==='cx_sessions'?[{person:identities.get(lookup('token')),version:'1'}]:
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
