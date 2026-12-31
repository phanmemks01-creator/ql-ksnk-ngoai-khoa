import {measured} from '../../../lib/cpu-budget'
import {cookies} from 'next/headers'
import {createClient} from '@supabase/supabase-js'
import {effectiveSupabaseUrl} from '../../../lib/supabase'
import {personFields,sessionCookie} from '../../../lib/auth'
import {NextResponse} from 'next/server';
import {hash,compare} from 'bcryptjs';
import {failureCode} from '../../../lib/readiness';
import {canOperateLegacy,db,signIn,signOut} from '../../../lib/auth';
import {timingSafeEqual,createHash} from 'crypto';
const digest=(v:string)=>createHash('sha256').update(v).digest();
export async function GET(){return NextResponse.json({authenticated:await canOperateLegacy()});}
export async function POST(req:Request){return measured(()=>cpuPOST(req))}
async function cpuPOST(req:Request){
 let step='request';
 try{
 const {username:raw,password,unit}=await req.json();
 const username=String(raw||'').trim().toLowerCase();
 const denied=()=>NextResponse.json({error:'Kiểm tra đơn vị, tên và mã đăng nhập.'},{status:401});
 const email=process.env.KSNK_AUTH_LINKS==='enabled'&&username.length<=254&&/^[^@\s]+@[^@\s]+$/.test(username)
 if(unit!=='general'||!email&&!/^[a-z0-9._-]{3,50}$/.test(username)||typeof password!=='string'||Buffer.byteLength(password)>72)return denied();
 step='config';
 const client=db(),minute=Math.floor(Date.now()/60000);
 step='rate_limit';
 const limit=await client.rpc('cx_attempt',{k:username+':'+minute});if(limit.error)throw limit.error;
 if(!Number.isSafeInteger(limit.data)||limit.data<1)throw new Error('rate limit');
 if(limit.data>10)return NextResponse.json({error:'Vui lòng thử lại sau một phút.'},{status:429});
 step='account';
 if(email){
  const auth=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(effectiveSupabaseUrl(),process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}}):db()
  const {data}=await auth.auth.signInWithPassword({email:username,password})
  if(!data.session||!data.user?.email_confirmed_at)return denied()
  const link=await client.from('nk_identity').select('person').eq('uid',data.user.id).maybeSingle()
  if(!link.data)return denied()
  const {data:person}=await client.from('cx_people').select(personFields).eq('id',link.data.person).eq('active',true).eq('unit',unit).eq('pending_login',false).maybeSingle()
  if(!person)return denied()
  await signIn(person)
  ;(await cookies()).set('nk_live',data.session.access_token,{...sessionCookie.options,maxAge:data.session.expires_in})
  return NextResponse.json({ok:true})
 }
 const lookup=()=>client.from('cx_people').select('*').eq('username',username).maybeSingle();
 let {data:user,error}=await lookup();if(error)throw error;
 const bootstrap=process.env.BOOTSTRAP_ADMIN_CODE||'';
 if(!user&&username==='admin'&&unit==='general'&&bootstrap.length>=12&&timingSafeEqual(digest(bootstrap),digest(password))){
 step='initial_setup';
 const ins=await client.from('cx_people').insert({username,name:'Quản trị Bệnh viện Ngoại khoa',unit,admin:true,credential:await hash(password,12)});
 if(ins.error&&ins.error.code!=='23505')throw ins.error;
 const result=await lookup();if(result.error)throw result.error;user=result.data;
 }
 step='access';
 if(!user?.active||user.unit!==unit||!await compare(password,user.credential))return denied();
 step='session';
 (await cookies()).delete("nk_live");await signIn(user);return NextResponse.json({ok:true});
 }catch(e){
  if(step==='request')return NextResponse.json({error:'Yêu cầu đăng nhập không hợp lệ.'},{status:400});
  const code=failureCode(e);
  console.error('[KSNK-DB] auth',step,code);
  const missing=['PGRST202','PGRST204','PGRST205','42P01','42703','42883'].includes(code);
  const error=missing
    ? 'Dữ liệu hệ thống Ngoại khoa chưa sẵn sàng. Vui lòng báo quản trị viên kiểm tra cài đặt SQL (DB01).'
    : 'Tạm thời chưa thể đăng nhập. Vui lòng thử lại hoặc báo quản trị viên (DB02).';
  return NextResponse.json({error},{status:503,headers:{'Cache-Control':'no-store'}});
 }
}
export async function DELETE(){await signOut();(await cookies()).delete("nk_live");return NextResponse.json({ok:true});}
