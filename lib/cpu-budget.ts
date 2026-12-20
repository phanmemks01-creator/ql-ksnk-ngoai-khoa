import {after} from 'next/server'
import {pressure} from './load-policy'

// Local pacing, not a Vercel billing meter. Count overlapping handlers once.
// Use fixed-size rolling buckets. No network writes or persistent user data.
const root=globalThis as typeof globalThis & {ksnkCpu?:{
 active:number;start:NodeJS.CpuUsage;minutes:Map<number,number>
}}
const state=root.ksnkCpu??={active:0,start:process.cpuUsage(),minutes:new Map<number,number>()}
export function budgetLevel(){
 const now=Math.floor(Date.now()/60000)
 let ms=0
 for(const [minute,cpu] of state.minutes){
  if(minute<=now-15)state.minutes.delete(minute)
  else ms+=cpu
 }
 // 5 CPU seconds per 15 minutes corresponds to 4 CPU hours in 30 days.
 const budget=Math.max(1,Number(process.env.KSNK_CPU_WINDOW_MS)||5000)
 return pressure(Math.max(ms*100/budget,Number(process.env.KSNK_CPU_PERCENT_FLOOR)||0))
}
export async function measured(run:()=>Promise<Response>){
 if(process.env.VERCEL_ENV!=='production')return run()
 if(state.active++===0)state.start=process.cpuUsage()
 try{
  const res=await run()
  if(res.headers.get('content-type')?.includes('application/json'))res.headers.set('X-KSNK-Load',String(budgetLevel()))
  return res
 }finally{
  if(--state.active===0){
   const delta=process.cpuUsage(state.start)
   const minute=Math.floor(Date.now()/60000)
   state.minutes.set(minute,(state.minutes.get(minute)||0)+(delta.user+delta.system)/1000)
   scheduleSample((delta.user+delta.system)/1000)
   budgetLevel()
  }
 }
}

// Combine samples from overlapping calls before publishing. Serverless workers
// may stop between flushes. This is a local estimate, never a billing receipt.
const batch={pending:0,last:0,queued:false}
function scheduleSample(ms:number){
 if(!(process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_ADMIN_KEY||process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_KEY))return
 batch.pending+=ms
 if(batch.queued||batch.pending<250&&Date.now()-batch.last<30000)return
 batch.queued=true
 batch.last=Date.now()
 try{
  after(async()=>{
   const amount=Math.ceil(batch.pending)
   batch.pending=0
   try{if(amount>0)await (await import('./cpu-sample')).sampleCpu(amount)}
   catch{console.warn('[KSNK] Không gửi được ước tính CPU')}
   finally{batch.queued=false}
  })
 }catch{batch.queued=false}
}
