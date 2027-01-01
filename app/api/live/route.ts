import {actor,db} from '../../../lib/auth'
import {cookies} from 'next/headers'
export async function GET(){
 const token=(await cookies()).get('nk_live')?.value
 if(!token)return new Response(null,{status:204})
 const a=await actor()
 if(!a)return new Response(null,{status:401})
 const client=db()
 const {data:{user}}=await client.auth.getUser(token)
 if(!user)return new Response(null,{status:401})
 const {data}=await client.from('nk_identity').select('person').eq('person',a.id).eq('uid',user.id).maybeSingle()
 if(!data)return new Response(null,{status:403})
 const until=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).exp
 return Response.json({id:a.id,token,until},{headers:{'Cache-Control':'private, no-store'}})
}
import {compare} from 'bcryptjs'
import {createClient} from '@supabase/supabase-js'
import {sessionCookie} from '../../../lib/auth'
import {effectiveSupabaseUrl} from '../../../lib/supabase'
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json')return new Response(null,{status:403})
 const a=await actor(),key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
 const error=(msg:string)=>Response.json({error:msg},{status:400})
 if(!a||a.pending_login||process.env.KSNK_AUTH_LINKS!=='enabled')return error('Chưa hỗ trợ tài khoản này.')
 const {password,email,secret,mode}=await req.json().catch(()=>null)??{}
 if(!['register','link','unlink'].includes(mode))return error('Thao tác không hợp lệ.')
 const server=db()
 const ready=await server.from('nk_identity').select('uid,person').limit(0)
 if(ready.error)return error('Chưa có bảng liên kết email. Vui lòng báo quản trị viên.')
 const throttle=await server.rpc('cx_attempt',{k:'link/'+a.id+'/'+Math.floor(Date.now()/60000)})
 if(throttle.error||!throttle.data||throttle.data>5)return error('Vui lòng thử lại sau một phút.')
 const account=await server.from('cx_people').select('credential').eq('id',a.id).eq('version',a.version).eq('active',true).single()
 if(typeof password!=='string'||Buffer.byteLength(password)>72||!account.data||!await compare(password,account.data.credential))return error('Kiểm tra mật khẩu hiện tại.')
 if(mode==='unlink'){
  const old=await server.from('nk_identity').select('uid').eq('person',a.id).maybeSingle()
  const r=await server.from('nk_identity').delete().eq('person',a.id)
  if(r.error)return error('Không thể hủy liên kết.')
  if(old.data?.uid)await server.auth.admin.updateUserById(old.data.uid,{app_metadata:{nk115_work_mail:null}}).catch(()=>{})
  ;(await cookies()).delete('nk_live')
  return Response.json({ok:true})
 }
 if(typeof email!=='string'||!email.includes('@')||email.length>254||typeof secret!=='string'||!secret||Buffer.byteLength(secret)>72)return error('Kiểm tra email và mật khẩu Supabase.')
 const auth=key?createClient(effectiveSupabaseUrl(),key,{auth:{detectSessionInUrl:false,persistSession:false,autoRefreshToken:false}}):db()
 if(mode==='register'){
  if(secret.length<12||secret===password)return error('Dùng mật khẩu riêng, ít nhất 12 ký tự.')
  const created=await auth.auth.signUp({email,password:secret,options:{emailRedirectTo:'https://ql-ksnk-ngoai-khoa-pied.vercel.app/connect/index.html'}})
  if(created.error?.status===429)return error('Supabase đang giới hạn đăng ký. Vui lòng chờ trước khi thử lại.')
  if(created.error)return error('Không thể đăng ký. Kiểm tra cấu hình email hoặc liên kết tài khoản đã có.')
  return Response.json({registered:true,confirmed:!!created.data.session})
 }
 const {data}=await auth.auth.signInWithPassword({email,password:secret})
 if(!data.session||!data.user?.email_confirmed_at)return error('Email chưa xác minh hoặc mật khẩu Supabase không đúng.')
 const existing=await server.from('nk_identity').select('uid').eq('person',a.id).maybeSingle()
 if(existing.error||existing.data&&existing.data.uid!==data.user.id)return error('Cần hủy liên kết cũ trước.')
 if(!existing.data){
  const saved=await server.from('nk_identity').insert({uid:data.user.id,person:a.id})
  if(saved.error)return error('Không thể liên kết email. Kiểm tra tài khoản đang dùng.')
 }
 ;(await cookies()).set('nk_live',data.session.access_token,{...sessionCookie.options,maxAge:data.session.expires_in})
 return Response.json({ok:true})
}
