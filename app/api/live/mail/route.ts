import {actor,db} from '../../../../lib/auth'
import {mailReady} from '../../../../lib/work-mail'
export const dynamic='force-dynamic'
async function preference(enabled?:boolean){
 const a=await actor()
 if(!a||a.pending_login)return Response.json({error:'Hãy đăng nhập lại.'},{status:401})
 const client=db(),ready=mailReady()
 const {data:link,error}=await client.from('nk_identity').select('uid').eq('person',a.id).maybeSingle()
 if(error)return Response.json({error:'Chưa đọc được liên kết.'},{status:503})
 if(!link)return Response.json({ready,linked:false,enabled:false})
 const {data:{user}}=await client.auth.admin.getUserById(link.uid)
 if(!user?.email_confirmed_at)return Response.json({error:'Không xác nhận được email.'},{status:409})
 if(enabled!==undefined){
  if(enabled&&!ready)return Response.json({error:'Chưa cấu hình dịch vụ gửi thư.'},{status:503})
  const saved=await client.auth.admin.updateUserById(link.uid,{app_metadata:{nk115_work_mail:enabled?a.id:null}})
  if(saved.error)return Response.json({error:'Chưa lưu được tùy chọn.'},{status:503})
 }
 return Response.json({ready,linked:true,enabled:enabled??(user.app_metadata?.nk115_work_mail===a.id)},{headers:{'Cache-Control':'private, no-store'}})
}
export async function GET(){return preference()}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return new Response(null,{status:403})
 const body=await req.json().catch(()=>null)
 if(typeof body?.enabled!=='boolean')return new Response(null,{status:400})
 return preference(body.enabled)
}