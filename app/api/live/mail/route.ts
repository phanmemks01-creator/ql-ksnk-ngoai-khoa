import {actor,db} from '../../../../lib/auth'
import {mailReady,testMail} from '../../../../lib/work-mail'
export const dynamic='force-dynamic'
async function preference(enabled?:boolean,test=false){
 const a=await actor()
 if(!a||a.pending_login)return Response.json({error:'Hãy đăng nhập lại.'},{status:401})
 const client=db(),ready=mailReady()
 const {data:link,error}=await client.from('nk_identity').select('uid').eq('person',a.id).maybeSingle()
 if(error)return Response.json({error:'Chưa đọc được liên kết.'},{status:503})
 if(!link&&(test||enabled!==undefined))return Response.json({error:'Hãy liên kết email trước.'},{status:409})
 if(!link)return Response.json({ready,linked:false,enabled:false})
 const {data:{user}}=await client.auth.admin.getUserById(link.uid)
 if(!user?.email_confirmed_at||!user.email)return Response.json({error:'Không xác nhận được email.'},{status:409})
 if(test){
  if(!ready)return Response.json({error:'Chưa cấu hình dịch vụ gửi thư.'},{status:503})
  const minute=Math.floor(Date.now()/60000)
  const limit=await client.rpc('cx_attempt',{k:'mail-test/'+a.id+'/'+minute})
  if(limit.error||limit.data!==1)return Response.json({error:'Vui lòng thử lại sau một phút.'},{status:429})
  if(!await testMail(user.email,link.uid,minute).catch(()=>false))
   return Response.json({error:'Dịch vụ chưa xác nhận gửi thư. Báo quản trị viên kiểm tra địa chỉ gửi và khóa Resend.'},{status:502})
 }
 if(enabled!==undefined){
  if(enabled&&!ready)return Response.json({error:'Chưa cấu hình dịch vụ gửi thư.'},{status:503})
  const saved=await client.auth.admin.updateUserById(link.uid,{app_metadata:{nk115_work_mail:enabled?a.id:null}})
  if(saved.error)return Response.json({error:'Chưa lưu được tùy chọn.'},{status:503})
 }
 return Response.json({ready,linked:true,address:user.email.replace(/^(.).*@/,'$1•••@'),enabled:enabled??(user.app_metadata?.nk115_work_mail===a.id)},{headers:{'Cache-Control':'private, no-store'}})
}
export async function GET(){return preference()}
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return new Response(null,{status:403})
 const body=await req.json().catch(()=>null)
 if(body?.test===true&&Object.keys(body).length===1)return preference(undefined,true)
 if(typeof body?.enabled!=='boolean')return new Response(null,{status:400})
 return preference(body.enabled)
}