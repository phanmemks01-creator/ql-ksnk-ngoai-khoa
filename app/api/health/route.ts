import {db} from '../../../lib/auth';
import {checkTable, loginTables} from '../../../lib/readiness';
export const dynamic='force-dynamic';
export async function GET(){
 const headers={'Cache-Control':'no-store'};
 try {
  const client=db();
  const checks=await Promise.all(Object.entries(loginTables).map(([name,fields])=>checkTable(client,name,fields)));
  if(checks.every(value=>value==='OK')) return Response.json({ok:true,supabaseDatabaseReachable:true},{headers});
  console.error('[KSNK-DB] login schema',checks.join('/'));
 } catch { console.error('[KSNK-DB] configuration'); }
 return Response.json({ok:false,error:'Dịch vụ đăng nhập chưa sẵn sàng. Quản trị viên kiểm tra nhật ký máy chủ.'},{status:503,headers});
}
