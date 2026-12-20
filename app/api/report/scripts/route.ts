import {featureScope,managedDepartments} from '../../../../lib/feature-permissions'
import {actor,db} from '../../../../lib/auth'
import {teamFor,keys,validPackage,type Unit,type Package} from '../../../../lib/team-script'
const source='CAI_DAT_SCRIPT_TO_NGOAI_KHOA'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function read(key:Unit){
 const {data,error}=await db().from('nk_legacy_rows').select('data').eq('sheet_name',source).eq('row_no',keys.indexOf(key)+1).maybeSingle()
 if(error)throw error
 return data?.data as {config:Package;version:string}|undefined
}
export async function GET(req:Request){
 const user=await actor(),params=new URL(req.url).searchParams,key=params.get('key') as Unit
 if(!user||!keys.includes(key))return reply({error:'Thiếu quyền báo cáo tổ'},403)
 const editing=params.get('config')==='1'
 if(editing&&!user.admin)return reply({error:'Chỉ quản trị viên được đọc mã'},403)
 try{
  if(!editing&&!user.admin){
   const scope=await featureScope(user,'reports','view')
   if(scope!=='hospital'&&!(scope==='team'&&managedDepartments(user).some(d=>teamFor(d)===key)))return reply({error:'Ngoài phạm vi tổ'},403)
  }
  const data=await read(key)
  if(!editing)return reply({url:data?.config.enabled&&validPackage(data.config)?data.config.url:''})
  if(data)return reply(data)
  let sheet=''
  if(key==='cssd'){
   const r=await db().from('nk_legacy_rows').select('data').eq('sheet_name','CAI_DAT_HE_THONG').eq('row_no',1).maybeSingle()
   const cfg=r.data?.data||{}
   const v=String(cfg['Đường link dữ liệu DỤNG CỤ']||cfg.BC_CSSD_SOURCE_URL||cfg['Đường link báo cáo DỤNG CỤ']||'')
   if(v.startsWith('https://docs.google.com/spreadsheets/d/'))sheet=v
   else if(/^[\w-]{20,}$/.test(v))sheet='https://docs.google.com/spreadsheets/d/'+v+'/edit'
  }
  return reply({version:null,sheet})
 }catch{return reply({error:'Chưa đọc được cấu hình'},503)}
}
export async function POST(req:Request){
 const user=await actor()
 if(!user?.admin||req.headers.get('origin')!==new URL(req.url).origin)return reply({error:'Thiếu quyền cài đặt'},403)
 const b=await req.json().catch(()=>null)
 if(!b||!keys.includes(b.key)||!validPackage(b.config)||!(b.version===null||typeof b.version==='string'))return reply({error:'Kiểm tra đường dẫn và hai tệp. Bật báo cáo cần URL /exec, Code.gs và Index.html.'},400)
 const {sheet,url,code,html,enabled}=b.config
 const data={config:{sheet,url,code,html,enabled},version:crypto.randomUUID(),updatedBy:user.id}
 try{
  const row=keys.indexOf(b.key)+1,table=db().from('nk_legacy_rows')
  const q=b.version?table.update({data}).eq('sheet_name',source).eq('row_no',row).eq('data->>version',b.version):table.insert({sheet_name:source,row_no:row,legacy_id:b.key,data})
  const result=await q.select('row_no').maybeSingle()
  if(result.error||!result.data)return reply({error:'Không lưu được. Tải lại và kiểm tra phiên bản cấu hình.'},409)
  return reply({version:data.version})
 }catch{return reply({error:'Chưa lưu được cấu hình.'},503)}
}
