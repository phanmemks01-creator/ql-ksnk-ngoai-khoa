import {measured} from '../../../lib/cpu-budget'
import {actor,db} from '../../../lib/auth'
import {randomUUID} from 'node:crypto'
const headers={'Cache-Control':'private, no-store'}
const json=(v:unknown,status=200)=>Response.json(v,{status,headers})
const types:Record<string,string>={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}
const uuid=(id:string)=>typeof id==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
function shorten(v:unknown,n=240){return typeof v==='string'?v.trim().slice(0,n):''}
function validUrl(url:string){try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
function result<T>(x:{error:unknown;data:T}){if(x.error)throw Error('db');return x.data}
function clean(row:any){if(!row)return null;const {path,...info}=row.info||{};return {...row,info:{...info,hasFile:!!path}}}
async function run(req:Request){
 const user=await actor()
 if(!user)return json({error:'Phiên đăng nhập đã hết hạn.'},401)
 const who=user.id,client=db(),files=client.storage.from('nk-library')
 const form=req.headers.get('content-type')?.startsWith('multipart/form-data')?await req.formData():null
 const b=form?JSON.parse(String(form.get('data'))):await req.json()
 const {op,id}=b
 const denied=()=>json({error:'Không có quyền hoặc mục này không còn khả dụng.'},403)
 const bad=(error:string)=>json({error},400)
 const conflict=()=>json({error:'Dữ liệu đã thay đổi. Hãy tải lại trước khi sửa.'},409)
 if(b.who!==who)return denied()
 if(op==='todayMeetings'){
  const start=Math.floor((Date.now()+25200000)/86400000)*86400000-25200000
  const rows=result(await client.from('nk_resources').select('title,starts').eq('kind','meeting').is('archived',null).or('owner.eq.'+who+',guests.cs.{'+who+'}').gte('starts',new Date(start).toISOString()).lt('starts',new Date(start+86400000).toISOString()).order('starts'))
  return json(rows||[])
 }
 if(op==='upcoming'){
  const rows=result(await client.from('nk_resources').select('title,starts,info').eq('kind','meeting').is('archived',null).or('owner.eq.'+who+',guests.cs.{'+who+'}').gt('starts',new Date().toISOString()).lt('starts',new Date(Date.now()+172800000).toISOString()).order('starts').limit(50))
  return json(rows?.map(x=>({title:x.title,starts:x.starts,info:{alarm:x.info?.alarm,replies:{[who]:x.info?.replies?.[who]}}})))
 }
 if(op==='list'){
  if(!['meeting','document'].includes(b.kind)||!Number.isSafeInteger(b.offset)||b.offset<0)return bad('Kỳ xem không hợp lệ.')
  const rows=result(await client.rpc('nk_resource_feed',{who,category:b.kind,trash:!!b.trash,term:shorten(b.term),folder:shorten(b.folder),since_at:b.from||null,until_at:b.to||null,off_rows:b.offset}))
  return json(rows.map(clean))
 }
 if(op==='people'){
  const people=[]
  for(let i=0;i<10000;i+=500){
   const page=result(await client.from('cx_people').select('id,name,department').eq('active',true).eq('pending_login',false).eq('unit','general').order('id').range(i,i+499))||[]
   people.push(...page);if(page.length<500)break
  }
  return json(people)
 }
 if(id&&!uuid(id))return denied()
 const existing=id?result(await client.from('nk_resources').select('*').eq('id',id).maybeSingle()):null
 const owner=existing?.owner===who
 if(id&&(!existing||(!owner&&(existing.archived||!existing.guests.includes(who)))))return denied()
 if(op==='task'&&owner&&existing.kind==='meeting'&&!existing.archived)return json({title:existing.title})
 if(op==='file'){
  if(!existing)return denied()
  const data=b.version&&owner?result(await client.from('nk_resource_log').select('snapshot').eq('resource',id).eq('rev',b.version).single())?.snapshot:existing
  if(!data?.info?.path)return denied()
  const doc=result(await files.download(data.info.path))
  if(!doc)return denied()
  const name=String(data.info.filename),ext=name.split('.').pop()?.toLowerCase()||''
  return new Response(doc,{headers:{...headers,'Content-Type':types[ext]||'application/octet-stream','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'",'Content-Disposition':(b.preview&&['pdf','png','jpg','jpeg'].includes(ext)?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(name)}})
 }
 if(op==='history'&&owner){
  const start=Number.isSafeInteger(b.offset)&&b.offset>=0?b.offset:0
  const rows=result(await client.from('nk_resource_log').select('rev,modified,snapshot').eq('resource',id).order('rev',{ascending:false}).range(start,start+19))
  return json(rows?.map(r=>({rev:r.rev,at:r.modified,title:r.snapshot.title,filename:r.snapshot.info?.filename})))
 }
 async function edit(changes:object){
  const row=result(await client.from('nk_resources').update(changes).eq('id',id).eq('rev',existing.rev).select('*').maybeSingle())
  return row?json(clean(row)):conflict()
 }
 if(existing&&existing.rev!==b.rev)return conflict()
 if(op==='reply'&&existing?.kind==='meeting'&&existing.guests.includes(who)&&['yes','no','pending'].includes(b.reply)){
  return edit({info:{...existing.info,replies:{...existing.info.replies,[who]:b.reply}}})
 }
 if(id&&!owner)return denied()
 if(op==='archive'&&existing)return edit({archived:existing.archived?null:new Date().toISOString()})
 if(op!=='save'||existing?.archived)return denied()
 const kind=existing?.kind||b.kind,meeting=kind==='meeting'
 if(!['meeting','document'].includes(kind))return denied()
 const title=shorten(b.title,180),detail=shorten(b.detail,3000),folder=shorten(b.folder,90)||'Chung'
 const chair=meeting?b.chair||who:who,secretary=meeting?b.secretary||'':''
 if(!Array.isArray(b.guests)||b.guests.length>500)return denied()
 const guests=[...new Set<string>([...b.guests,chair,secretary].filter(x=>x&&x!==who))]
 if(guests.some(x=>!uuid(x))||(!meeting&&folder==='Tài liệu cá nhân'&&guests.length))return denied()
 if(guests.length){
  const allowed=result(await client.from('cx_people').select('id').eq('unit','general').eq('active',true).eq('pending_login',false).in('id',guests))
  if(allowed?.length!==guests.length)return bad('Có nhân viên chưa có tài khoản hoạt động.')
 }
 const starts=meeting?new Date(b.starts):new Date(existing?.starts||Date.now()),ends=meeting?new Date(b.ends):null
 if(!title||meeting&&(!ends||!(ends>starts)||!detail))return bad('Nhập tiêu đề, nội dung và thời gian kết thúc sau giờ bắt đầu.')
 if(!meeting&&detail&&!validUrl(detail))return bad('Liên kết tài liệu phải dùng HTTPS.')
 const changed=existing&&meeting&&(+new Date(existing.starts)!==+starts||+new Date(existing.ends)!==Number(ends))
 const info={...existing?.info,chair,secretary,folder,location:shorten(b.location,450),external:shorten(b.external,1800),minutes:shorten(b.minutes,10000),alarm:[0,15,30,60,1440].includes(b.alarm)?b.alarm:30,replies:Object.fromEntries(guests.map(g=>[g,changed?'pending':existing?.info?.replies?.[g]||'pending']))}
 const file=form?.get('file')
 let uploaded=''
 if(file instanceof File&&file.size){
  const ext=file.name.split('.').pop()?.toLowerCase()||''
  if(!Object.hasOwn(types,ext)||file.size>3145728)return bad('Chọn PDF, ảnh JPG/PNG hoặc DOCX, XLSX, PPTX tối đa 3 MB.')
  const buf=new Uint8Array(await file.slice(0,5).arrayBuffer())
  if(!(ext==='pdf'?Buffer.from(buf).toString()==='%PDF-':ext==='png'?buf[0]===137&&buf[1]===80:ext.startsWith('jp')?buf[0]===255&&buf[1]===216:buf[0]===80&&buf[1]===75))return bad('Nội dung không khớp định dạng tệp.')
  uploaded=who+'/'+randomUUID()+'.'+ext
  result(await files.upload(uploaded,file,{contentType:types[ext],upsert:false}))
  info.path=uploaded;info.filename=file.name
 }
 if(!meeting&&!detail&&!info.path)return bad('Chọn tệp hoặc nhập liên kết HTTPS.')
 const fields={title,detail,kind,starts,ends,guests,info}
 const write=existing?client.from('nk_resources').update(fields).eq('id',id).eq('owner',who).eq('rev',existing.rev):client.from('nk_resources').insert({...fields,owner:who})
 const saved=await write.select('*').maybeSingle()
 if(!saved.data&&uploaded&&(!saved.error||saved.status>=400&&saved.status<500))await files.remove([uploaded])
 if(saved.error)throw Error('save')
 return saved.data?json(clean(saved.data)):conflict()
}
export async function POST(req:Request){return measured(()=>cpuPOST(req))}
async function cpuPOST(req:Request){
 try{return await run(req)}catch{return json({error:'Không thể thực hiện. Kiểm tra kết nối và thử lại.'},503)}
}
