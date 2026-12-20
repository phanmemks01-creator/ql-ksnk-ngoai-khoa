import {actor,db} from '../../../../lib/auth'
import {featureScope} from '../../../../lib/feature-permissions'
const metadata='id,name,kind,stage,parent,source,created_at'
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private,no-store'}})
const deny=()=>reply({error:'Không đủ quyền truy cập phiên bản.'},403)
const table=()=>db().from('nk_management_editions')
const uuid=(s:string)=>typeof s==='string'&&/^[0-9a-f-]{36}$/.test(s)
export async function GET(req:Request){
 const u=await actor(),q=new URL(req.url).searchParams
 if(!u||!u.admin&&await featureScope(u,'reports','view')==='none')return deny()
 const kind=q.get('kind')==='layout'?'layout':'report'
 if(kind==='report'&&!u.admin)return deny()
 const id=q.get('id')
 if(id){
  if(!uuid(id))return deny()
  const {data:r,error}=await table().select('id,name,kind,stage,parent,source,created_at,author,payload').eq('id',id).maybeSingle()
  if(error||!r||r.kind==='report'&&!u.admin||r.kind==='layout'&&r.author!==u.id)return deny()
  if(r.stage>0){
   const src=await table().select('payload').eq('kind','report').eq('id',r.source).single()
   if(!src.data)return deny()
   return reply({...r,payload:src.data.payload})
  }
  return reply(r)
 }
 const offset=Math.max(0,Math.trunc(Number(q.get('offset'))||0))
 let query=table().select(metadata).order('created_at',{ascending:false}).range(offset,offset+19)
 if(kind==='report')query=query.eq('kind','report')
 else query=query.in('kind',['layout','shared']).or('kind.eq.shared,author.eq.'+u.id)
 const {data,error}=await query
 return error?reply({error:'Không tải được lịch sử.'},503):reply(data)
}
export async function POST(req:Request){
 const u=await actor()
 if(!u||req.headers.get('origin')!==new URL(req.url).origin)return deny()
 const b=await req.json().catch(()=>null)
 if(!b||!['layout','shared','report'].includes(b.kind))return deny()
 if(!u.admin&&(b.kind!=='layout'||await featureScope(u,'reports','view')==='none'))return deny()
 const author=u.id
 let row
 if(b.kind==='report'&&uuid(b.parent)){
  const {data:prev}=await table().select(metadata).eq('kind','report').eq('id',b.parent).maybeSingle()
  if(!prev||prev.stage>=4||b.stage!==prev.stage+1)return deny()
  row={kind:'report',author,parent:prev.id,stage:b.stage,source:prev.source||prev.id,name:prev.name}
 }else{
  if(b.parent||typeof b.name!=='string'||!b.name.trim()||b.name.length>240||!b.payload)return deny()
  if(b.kind==='report'){
   if(!Array.isArray(b.payload.chapters)||!b.payload.chapters.length||JSON.stringify(b.payload).length>2500000)return reply({error:'Bản lưu trống hoặc vượt dung lượng. Hãy thu hẹp kỳ.'},400)
  }else if(!Array.isArray(b.payload)||!b.payload.length||b.payload.length>8||JSON.stringify(b.payload).length>12000)return deny()
  row={author,kind:b.kind,name:b.name.trim(),stage:0,payload:b.payload}
 }
 const {error,data}=await table().insert(row).select(metadata).single()
 return error?reply({error:'Không lưu được hoặc phiên bản này đã chuyển trạng thái. Hãy tải lại lịch sử.'},409):reply(data)
}
