import {actor,db} from '../../../../lib/auth'
import {cookies} from 'next/headers'
export const maxDuration=300
export const dynamic='force-dynamic'

// Send only a refresh signal. All content is fetched through existing permission checks.
export async function GET(req:Request){
 const stop=()=>new Response(null,{status:204,headers:{'Cache-Control':'private, no-store'}})
 if(process.env.KSNK_AUTH_LINKS!=='enabled'||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)return stop()
 const token=(await cookies()).get('nk_live')?.value
 if(!token)return stop()
 const person=await actor()
 if(!person||person.pending_login)return stop()
 const client=db()
 const {data:{user}}=await client.auth.getUser(token)
 if(!user?.email_confirmed_at)return stop()
 const link=await client.from('nk_identity').select('person').eq('person',person.id).eq('uid',user.id).maybeSingle()
 if(!link.data)return stop()
 const ttl=Number(JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).exp)*1000-Date.now()
 if(!Number.isFinite(ttl)||ttl<2000)return stop()
 await client.realtime.setAuth(token)
 let finish=()=>{}
 const body=new ReadableStream<Uint8Array>({
  start(controller){
   let done=false
   const enc=new TextEncoder()
   const send=(kind:string)=>{if(!done)controller.enqueue(enc.encode('data: '+kind+'\n\n'))}
   const expiry=setTimeout(()=>finish(),Math.min(240000,ttl))
   const keep=setInterval(()=>{if(!done)controller.enqueue(enc.encode(': keepalive\n\n'))},25000)
   finish=()=>{
    if(done)return
    done=true
    clearInterval(keep);clearTimeout(expiry)
    req.signal.removeEventListener('abort',finish)
    try{controller.close()}catch{}
    void client.removeAllChannels().finally(()=>client.realtime.disconnect())
   }
   if(req.signal.aborted){finish();return}
   req.signal.addEventListener('abort',finish,{once:true})
   controller.enqueue(enc.encode('retry: 10000\n\n'))
   client.channel('inbox-'+person.id).on('postgres_changes',{event:'*',schema:'public',table:'nk_signal',filter:'person=eq.'+person.id},payload=>{
    const row=payload.new as Record<string,unknown>
    if(row?.person===person.id)send(row.kind==='resource'?'resource':row.kind==='chat'?'chat':'work')
   }).subscribe(status=>{
    if(status==='SUBSCRIBED')send('online')
    else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){send('offline');finish()}
   })
  },
  cancel(){finish()}
 })
 return new Response(body,{headers:{'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform','X-Accel-Buffering':'no'}})
}