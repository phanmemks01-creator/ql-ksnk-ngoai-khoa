// Kiểm tra phía máy chủ cho đúng bản Production. Không tạo người dùng hoặc phiên đăng nhập.
import { randomUUID } from 'node:crypto';
import { supabaseAdmin, DEFAULT_SUPABASE_PROJECT_REF, effectiveSupabaseUrl } from '../lib/supabase.ts';
import { checkTable, failureCode, loginTables, workTables } from '../lib/readiness.ts';
const log = (name, result) => console.log('[KSNK-DB]',name,result);
async function verify() {
 log('work_mail',process.env.RESEND_API_KEY?.trim()&&process.env.KSNK_MAIL_FROM?.trim()?'CONFIGURED':'NOT_CONFIGURED')
 let client;
 try {
  effectiveSupabaseUrl();
  client = supabaseAdmin();
 } catch { log('configuration','INVALID_URL_OR_KEY'); return; }
 if (!client) { log('configuration','NO_SERVER_KEY'); return; }
 log('target',DEFAULT_SUPABASE_PROJECT_REF);
 const linked=await client.from('nk_identity').select('person',{count:'exact',head:true}).abortSignal(AbortSignal.timeout(8000))
 if(!linked.error)log('linked_accounts',linked.count)
 const tests = Object.entries({...loginTables,...workTables,nk_identity:"uid,person",nk_signal:"person,kind"});
 await Promise.all(tests.map(async ([name, fields]) => log(name,await checkTable(client,name,fields))));
 // Gọi một lần với khóa riêng không thuộc tài khoản nào. Bộ đếm tự hết hạn sau 2 phút.
 if(process.env.KSNK_AUTH_LINKS==='enabled'){
  try{
   const test=client.channel('check-'+randomUUID()).on('postgres_changes',{event:'*',schema:'public',table:'nk_signal',filter:'person=eq.'+randomUUID()},()=>{})
   const state=await new Promise(resolve=>{
    const timeout=setTimeout(()=>resolve('TIMEOUT'),9000)
    test.subscribe(status=>{clearTimeout(timeout);resolve(status)})
   })
   log('realtime',state)
  }catch{log('realtime','UNAVAILABLE')}
  finally{await client.removeAllChannels().catch(()=>{});client.realtime.disconnect()}
 }
 const r = await client.rpc('cx_attempt',{k:'probe/'+randomUUID()}).abortSignal(AbortSignal.timeout(8000));
 log('cx_attempt',!r.error && r.data===1 ? 'OK' : failureCode(r.error,r.status));
 const admin = await client.from('cx_people').select('admin').eq('unit','general')
   .eq('active',true).eq('admin',true).limit(1).abortSignal(AbortSignal.timeout(8000));
 const code = process.env.BOOTSTRAP_ADMIN_CODE||'';
 const valid = code.length>=12 && Buffer.byteLength(code)<=72;
 log('admin_setup',admin.error ? failureCode(admin.error,admin.status) :
   admin.data?.length || valid ? 'OK' : 'CHECK_INITIAL_SETUP');
 for (const bucket of ['connect-files','documents']) {
  const {data,error} = await client.storage.getBucket(bucket);
  log(bucket,error ? 'UNAVAILABLE' : data?.public===false ? 'OK' : 'CHECK_PRIVATE');
 }
}
if (process.env.VERCEL_ENV==='production') {
 try {await verify();} catch (e) {log('preflight',failureCode(e));}
}
