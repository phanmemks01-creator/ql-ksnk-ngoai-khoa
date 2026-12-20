import {measured} from '../../../../lib/cpu-budget'
import {actor,db} from '../../../../lib/auth'
import {privateSheet} from '../../../../lib/google-sheet'
import {sourceMetrics,type SourceConfig} from '../../../../lib/source-metrics'
const sheet='NGUON_BAO_CAO_NGOAI_KHOA'
const keys=['cssd','vsmt','linen','monitor']
type Source={id:string;config:SourceConfig;enabled:boolean}
async function fetchRows(key:string){
 const r=await db().from('nk_legacy_rows').select('data').eq('sheet_name',sheet).eq('row_no',keys.indexOf(key)+1).maybeSingle()
 if(r.error)throw r.error
 return {sources:(r.data?.data?.sources||[]) as Source[],version:r.data?.data?.version??null}
}
async function calculate(cfg:SourceConfig,from:string,to:string){
 const tab=await privateSheet(cfg.spreadsheet,cfg.sheet)
 if(!tab)throw Error('Chưa cấu hình tài khoản dịch vụ Google Sheets phía máy chủ.')
 return {sheet:tab.name,metrics:sourceMetrics(cfg,tab.rows,from,to)}
}
export async function GET(req:Request){return measured(()=>cpuGET(req))}
async function cpuGET(req:Request){
 const user=await actor(),params=new URL(req.url).searchParams,key=params.get('key')||''
 if(!user||!keys.includes(key))return Response.json({error:'Ngoài phạm vi'},{status:403})
 try{
  if(params.get('config')==='1'){if(!user.admin)return Response.json({error:'Thiếu quyền cấu hình'},{status:403});return Response.json(await fetchRows(key),{headers:{'Cache-Control':'no-store'}})}
  if(!(user.admin||user.legacy_operator&&user.work_view))return Response.json({error:'Thiếu quyền xem báo cáo bộ phận'},{status:403})
  const {sources}=await fetchRows(key)
  return Response.json({results:await Promise.all(sources.filter(s=>s.enabled).map(async s=>{try{return {id:s.id,name:s.config.name,...await calculate(s.config,params.get('from')||'',params.get('to')||'')}}catch(e){return {id:s.id,name:s.config.name,error:e instanceof Error?e.message:'Không đọc được nguồn'}}}))},{headers:{'Cache-Control':'private,no-store'}})
 }catch{return Response.json({error:'Không tải được danh mục nguồn'},{status:503})}
}
// The old editor used an independent four-team catalog. Preserve archived reads only.
export async function POST(){
 return Response.json({error:'Hãy tải lại trang và mở Cài đặt → Đường link báo cáo để sửa hoặc chạy thử.'},{status:410})
}
