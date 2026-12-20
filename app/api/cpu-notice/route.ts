import {actor} from '../../../lib/auth'
import {sampleCpu} from '../../../lib/cpu-sample'
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private,no-store'}})
async function serve(req:Request){
 try{
  const user=await actor()
  if(!user)return reply({error:'Cần đăng nhập.'},401)
  let manual:boolean|null=null,providerMs:number|null=null
  if(req.method==='POST'){
   if(!user.admin||req.headers.get('origin')!==new URL(req.url).origin)return reply({error:'Cần quyền quản trị.'},403)
   const b=await req.json().catch(()=>null)
   if(Number.isSafeInteger(b?.seconds)&&b.seconds>=0&&b.seconds<=3600000)providerMs=b.seconds*1000
   else if(typeof b?.manual!=='boolean')return reply({error:'Thiếu trạng thái.'},400)
   else manual=b.manual
  }
  const result=await sampleCpu(0,manual,providerMs)
  const {daily,rolling,manual:alert,changed_at}=result
  return reply(user.admin?result:{daily,rolling,manual:alert,changed_at})
 }catch{return reply({error:'Chưa đọc được mức CPU ước tính.'},503)}
}
export const GET=serve
export const POST=serve
