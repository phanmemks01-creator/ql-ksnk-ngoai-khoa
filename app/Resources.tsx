'use client'
import {useState,useEffect,useRef} from 'react'
import {CalendarDays,Files,Search,ChevronLeft,ChevronRight,Plus,Folder,Trash2,Users,Clock,ArrowLeft,Check} from 'lucide-react'
type Person={id:string;name:string;department:string}
type Row={id:string;owner:string;guests:string[];kind:string;title:string;detail:string;starts:string;ends:string;archived?:string;rev:number;info:Record<string,any>}
const folders=['Chung','Văn bản chỉ đạo','Quy trình KSNK','Biểu mẫu','Vệ sinh môi trường','Đồ vải – Giặt là','Khử khuẩn – Tiệt khuẩn','Giám sát KSNK','Đào tạo – Tập huấn','Báo cáo','Biên bản họp','Tài liệu cá nhân']
const vn=(d:Date)=>new Date(d.getTime()+25200000).toISOString().slice(0,16)
const day=(v:string)=>vn(new Date(v)).slice(0,10)
const midnight=(s:string)=>new Date(s+'T00:00:00+07:00')
const add=(s:string,n:number)=>day(new Date(+midnight(s)+n*86400000).toISOString())
const display=(v:string)=>new Date(v).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'})
const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d')
const replies:Record<string,string>={yes:'Tham gia',no:'Vắng mặt',pending:'Chưa phản hồi'}
function saveBlob(blob:Blob,name:string){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function calendar(r:Row){
 const field=(s:string)=>s.replace(/\\/g,'\\\\').replace(/[;,]/g,x=>'\\'+x).replace(/\r?\n|\r/g,'\\n')
 const stamp=(s:string)=>new Date(s).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z')
 saveBlob(new Blob([['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//KSNK 115//VI','BEGIN:VEVENT','UID:'+r.id+'@ksnk115','SEQUENCE:'+r.rev,'DTSTAMP:'+stamp(new Date().toISOString()),'DTSTART:'+stamp(r.starts),'DTEND:'+stamp(r.ends),'SUMMARY:'+field(r.title),'LOCATION:'+field(r.info.location||''),'DESCRIPTION:'+field(r.detail),...(r.info.alarm?['BEGIN:VALARM','TRIGGER:-PT'+r.info.alarm+'M','ACTION:DISPLAY','DESCRIPTION:Nhắc họp','END:VALARM']:[]),'END:VEVENT','END:VCALENDAR',''].join('\r\n')],{type:'text/calendar'}),'Lich-hop.ics')
}
export default function Resources({meeting,who}:{meeting:boolean;who:string}){
 const [people,setPeople]=useState<Person[]>([]),[items,set]=useState<Row[]>([]),[error,warn]=useState(''),[busy,lock]=useState(false),[loading,wait]=useState(true)
 const [page,move]=useState(0),[term,find]=useState(''),[folder,choose]=useState(''),[trash,bin]=useState(false),[reload,tick]=useState(0)
 const [view,mode]=useState('Danh sách'),[anchor,go]=useState(vn(new Date()).slice(0,10)),[focus,select]=useState('')
 const [draft,edit]=useState<Partial<Row>|null>(null),[guests,invite]=useState<string[]>([]),[q,search]=useState(''),[dest,store]=useState('Chung')
 const [history,log]=useState<any[]>([]),[historyId,show]=useState(''),[preview,open]=useState('')
 const editor=useRef<HTMLDialogElement>(null)
 const minutes=!meeting&&folder==='Biên bản họp',kind=meeting||minutes?'meeting':'document'
 const dict=new Map(people.map(p=>[p.id,p.name])),others=people.filter(p=>p.id!==who)
 const name=(id:string)=>dict.get(id)||(id===who?'Tôi':'Tài khoản không hoạt động')
 const month=anchor.slice(0,7)+'-01',week=view==='Tháng'?month:anchor
 const start=add(week,-((midnight(week).getUTCDay())%7)),days=view==='Tháng'?42:7
 const grid=meeting&&view!=='Danh sách'&&!trash
 const request=async(data:any,file?:File)=>{
  const payload=JSON.stringify({...data,who})
  const form=new FormData();form.set('data',payload);if(file)form.set('file',file)
  const response=await fetch('/api/resources',{method:'POST',body:file?form:payload,headers:file?{}:{'Content-Type':'application/json'},cache:'no-store'})
  if(!response.ok)throw Error((await response.json()).error||'Không thực hiện được.')
  return data.op==='file'?response.blob():response.json()
 }
 const [dirError,directory]=useState('')
 useEffect(()=>{let valid=true;request({op:'people'}).then(p=>{if(valid)setPeople(p)}).catch(()=>{if(valid)directory('Chưa tải được danh sách nhân viên. Hãy tải lại trang.')});return()=>{valid=false}},[who])
 useEffect(()=>{
  let valid=true;wait(true);set([]);warn('');show('')
  const timer=setTimeout(async()=>{
   try{
    let data:Row[]=[],offset=grid?0:page*50
    do{
     const list=await request({op:'list',kind,term,trash,folder:kind==='meeting'?'':folder,offset,from:grid?midnight(start):null,to:grid?midnight(add(start,days)):null})
     if(!valid)return
     data=data.concat(list.slice(0,grid?50:51));offset+=50
     if(!grid||list.length<=50)break
    }while(valid)
    if(valid)set(data)
   }catch(e){if(valid)warn(String(e))}finally{if(valid)wait(false)}
  },220)
  return()=>{valid=false;clearTimeout(timer)}
 },[who,page,term,kind,folder,trash,reload,start,days,grid])
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview])
 useEffect(()=>{if(draft)editor.current?.showModal()},[draft])
 useEffect(()=>{
  const refresh=()=>{if(!draft&&!document.hidden)tick(x=>x+1)}
  window.addEventListener('nk-resources',refresh)
  return ()=>window.removeEventListener('nk-resources',refresh)
 },[draft])
 function begin(r?:Row){
  warn('');invite(r?.guests||[]);search('');store(r?.info.folder||folder||'Chung')
  const at=focus?midnight(focus).getTime()+8*3600000:Math.ceil((Date.now()+60000)/900000)*900000
  edit(r||{starts:new Date(at).toISOString(),ends:new Date(at+3600000).toISOString(),info:{}})
 }
 function reset(){move(0);select('');show('')}
 async function run(fn:()=>Promise<void>){if(busy)return;lock(true);warn('');try{await fn()}catch(e){warn(e instanceof Error?e.message:'Chưa thực hiện được.')}finally{lock(false)}}
 function patch(row:Row){
  set(old=>old.map(x=>x.id===row.id?row:x));show('')
 }
 function changeDate(step:number){
  reset()
  if(view==='Tháng'){const date=new Date(month+'T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+step);go(day(date.toISOString()))}
  else go(add(anchor,step*7))
 }
 function group(ids:string[]){invite(g=>ids.every(id=>g.includes(id))?g.filter(id=>!ids.includes(id)):[...new Set([...g,...ids])])}
 function file(r:Row,version?:number,filename=r.info.filename,inline=false){
  run(async()=>{const blob=await request({op:'file',id:r.id,version,preview:inline})
   if(inline)open(URL.createObjectURL(blob));else saveBlob(blob,filename)})
 }
 const shown=grid?items.filter(r=>!focus||+new Date(r.starts)<+midnight(add(focus,1))&&+new Date(r.ends)>+midnight(focus)):items.slice(0,50)
 const selected=others.filter(p=>norm(p.name+' '+p.department).includes(norm(q)))
 return <main className="hub">
 <nav><a href="/ngoai-khoa"><ArrowLeft/> Tổng quan</a><a aria-current={meeting} href="?work=meeting"><CalendarDays/> Lịch họp</a><a aria-current={!meeting} href="?work=document"><Files/> Kho tài liệu</a></nav>
 <header><div><small>NGOẠI KHOA 115 · KSNK</small><h1>{meeting?'Lịch họp':'Kho tài liệu'}</h1><p>{meeting?'Giờ Việt Nam · Lịch của tôi và các cuộc họp được mời':'Tệp và liên kết được chia sẻ với tôi hoặc do tôi quản lý'}</p></div>
 {!trash&&!minutes&&<button className="primary" onClick={()=>begin()}><Plus/>{meeting?'Đặt lịch họp':'Thêm tài liệu'}</button>}</header>
 <div className="hub-tools"><label><Search/><input type="search" placeholder="Tìm tiêu đề, nội dung…" value={term} onChange={e=>{reset();find(e.target.value)}}/></label>
 {meeting&&!trash&&['Tháng','Tuần','Danh sách'].map(v=><button key={v} aria-pressed={v===view} onClick={()=>{reset();mode(v)}}>{v}</button>)}
 <button aria-pressed={trash} onClick={()=>{reset();choose('');bin(!trash)}}><Trash2/>{meeting?'Đã hủy':'Thùng rác'}</button>
 <button onClick={()=>tick(n=>n+1)}>Tải lại</button></div>
 <div className={meeting||trash?'':'hub-layout'}>
 {!meeting&&!trash&&<aside>{['',...folders].map(f=><button key={f} aria-pressed={f===folder} onClick={()=>{reset();choose(f)}}><Folder/>{f||'Tất cả tài liệu'}</button>)}</aside>}
 <section>
 {grid&&<div className="calendar"><div className="hub-tools"><button aria-label="Trước" onClick={()=>changeDate(-1)}><ChevronLeft/></button><b>{view==='Tháng'?'Tháng '+month.slice(5,7)+' / '+month.slice(0,4):display(midnight(start).toISOString()).split(' ').pop()+' – '+display(midnight(add(start,6)).toISOString()).split(' ').pop()}</b><button aria-label="Sau" onClick={()=>changeDate(1)}><ChevronRight/></button><button onClick={()=>{go(vn(new Date()).slice(0,10));select('')}}>Hôm nay</button></div>
 <div className="hub-days">{['T2','T3','T4','T5','T6','T7','CN'].map(d=><b key={d}>{d}</b>)}{Array.from({length:days},(_,i)=>{
 const d=add(start,i),hits=items.filter(r=>+new Date(r.starts)<+midnight(add(d,1))&&+new Date(r.ends)>+midnight(d))
 return <button key={d} aria-label={d+' · '+hits.length+' cuộc họp'} aria-pressed={d===focus} onClick={()=>select(d===focus?'':d)} className={d===vn(new Date()).slice(0,10)?'today':view==='Tháng'&&!d.startsWith(month.slice(0,7))?'outside':''}>{+d.slice(-2)}{hits.length>0&&<span>{hits.length} <em>{hits[0].title}</em></span>}</button>})}</div></div>}
 {error&&!draft&&<p role="alert">{error}</p>}
 {loading?<p role="status">Đang tải…</p>:!shown.length?<div className="hub-empty">{meeting?<CalendarDays/>:<Folder/>}<h3>{trash?'Chưa có mục đã gỡ':term?'Không tìm thấy kết quả':meeting?'Chưa có cuộc họp trong khoảng này':'Chưa có tài liệu trong mục này'}</h3></div>:null}
 {shown.map(r=>{
 const mine=r.owner===who,x=r.info,attendees=[r.owner,...r.guests],meetingItem=r.kind==='meeting'
 return <article key={r.id}><div className="hub-meta"><span>{meetingItem?minutes?'Biên bản họp':+new Date(r.ends)<Date.now()?'Đã kết thúc':'Lịch họp':x.folder||'Chung'}</span><small>{name(r.owner)} · Phiên bản {r.rev}</small></div>
 <h2>{r.title}</h2>
 {meetingItem?<><p><Clock/> {display(r.starts)} – {display(r.ends)}</p><b>{x.location}</b><p>{r.detail}</p>
 <div className="hub-people"><Users/> Chủ trì · {name(x.chair||r.owner)} {x.secretary&&' | Thư ký · '+name(x.secretary)}</div>
 <details><summary>Thành phần tham gia ({attendees.length} tài khoản){x.external?' và khách mời':''}</summary>
 {attendees.map(id=><p key={id}>{name(id)} · {id===r.owner?'Người tổ chức':replies[x.replies?.[id]||'pending']}</p>)}{x.external&&<p>Ngoài hệ thống · {x.external}</p>}</details>
 {x.minutes?<div className="hub-note"><strong>Biên bản và kết luận</strong><p>{x.minutes}</p><button onClick={()=>saveBlob(new Blob(['\ufeff',r.title,'\n',display(r.starts),'\n',x.minutes],{type:'text/plain'}),'Bien-ban.txt')}>Tải biên bản</button></div>:minutes&&<p>Chưa ghi biên bản.</p>}</>:<p>{x.filename||r.detail}</p>}
 <div className="hub-tools">{!trash&&<>
 {meetingItem&&<><button onClick={()=>calendar(r)}>Thêm vào lịch cá nhân</button>
 {!mine&&Object.entries(replies).map(([reply,label])=><button key={reply} aria-pressed={reply===(x.replies?.[who]||'pending')} disabled={busy} onClick={()=>run(async()=>patch(await request({op:'reply',id:r.id,rev:r.rev,reply})))}>{label}</button>)}
 {mine&&<button onClick={()=>{sessionStorage.setItem('meeting-task-'+who,JSON.stringify({id:r.id}));location.href='/ngoai-khoa?work=task'}}>Giao việc sau họp</button>}</>}
 {!meetingItem&&/^https:\/\//i.test(r.detail)&&<a href={r.detail} target="_blank" rel="noreferrer">Mở liên kết ↗</a>}
 {x.hasFile&&<>{/\.(pdf|png|jpe?g)$/i.test(x.filename)&&<button onClick={()=>file(r,undefined,x.filename,true)}>Xem trước</button>}<button onClick={()=>file(r)}>Tải tệp</button></>}
 {mine&&<button onClick={()=>begin(r)}>{meetingItem?'Sửa / Ghi biên bản':'Sửa / Thay tệp'}</button>}
 </>}
 {mine&&<><button onClick={()=>run(async()=>{if(historyId===r.id){show('');return}log(await request({op:'history',id:r.id}));show(r.id)})}>Lịch sử</button>
 <button disabled={busy} onClick={()=>{if(confirm(trash?'Khôi phục mục này?':'Gỡ mục này đối với tất cả người tham gia?'))run(async()=>{await request({op:'archive',id:r.id,rev:r.rev});set(old=>old.filter(v=>v.id!==r.id));if(items.length>=50||items.length===1&&page){move(Math.max(0,page-1));tick(n=>n+1)}})}}>{trash?'Khôi phục':meetingItem?'Hủy họp':'Gỡ tài liệu'}</button></>}</div>
 {historyId===r.id&&<div>{!history.length&&'Chưa có phiên bản trước.'}{history.map(v=><p key={v.rev}>V{v.rev} · {display(v.at)} · {v.title} {v.filename&&<button onClick={()=>file(r,v.rev,v.filename)}>Tải {v.filename}</button>}</p>)}{history.length>0&&history.length%20===0&&<button onClick={()=>run(async()=>{const more=await request({op:'history',id:r.id,offset:history.length});log([...history,...more]);if(!more.length)warn('Đã hết lịch sử.')})}>Xem thêm</button>}</div>}
 </article>})}
 {!grid&&<div className="hub-tools"><button disabled={!page||loading} onClick={()=>move(page-1)}>Trước</button> Trang {page+1} <button disabled={items.length<=50||loading} onClick={()=>move(page+1)}>Sau</button></div>}
 </section></div>
 {preview&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>open('')}><button onClick={()=>open('')}>Đóng</button><iframe title="Xem trước tài liệu" src={preview} style={{width:'100%',height:'70dvh'}}/></dialog>}
 {draft&&<dialog ref={editor} onCancel={e=>{if(busy)e.preventDefault();else edit(null)}}>
 <form key={draft.id||'new'} onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget)
 run(async()=>{
 const convert=(k:string)=>d.get(k)?new Date(d.get(k)+':00+07:00').toISOString():null
 const f=d.get('file') as File
 await request({op:'save',kind,id:draft.id,rev:draft.rev,...Object.fromEntries(d),file:undefined,starts:convert('starts'),ends:convert('ends'),guests,alarm:Number(d.get('alarm')),folder:dest},f.size?f:undefined)
 edit(null);reset();find('');if(!meeting&&!minutes)choose(dest);if(meeting){go(String(d.get('starts')).slice(0,10));mode('Tuần')}tick(n=>n+1)
 })}}>
 <h2>{draft.id?'Cập nhật':meeting?'Đặt lịch họp':'Thêm tài liệu'}</h2>
 <label>Tiêu đề<input name="title" required maxLength={180} defaultValue={draft.title}/></label>
 {kind==='meeting'?<>
 <div className="hub-pair">{['starts','ends'].map((k,i)=><label key={k}>{i?'Kết thúc':'Bắt đầu'}<input type="datetime-local" name={k} required defaultValue={vn(new Date(i?draft.ends!:draft.starts!))}/></label>)}</div>
 <label>Phòng họp hoặc đường dẫn trực tuyến<input name="location" maxLength={450} defaultValue={draft.info?.location}/></label>
 <label>Nội dung<textarea required name="detail" maxLength={3000} defaultValue={draft.detail}/></label>
 <div className="hub-pair">{['chair','secretary'].map((role,i)=><label key={role}>{i?'Thư ký':'Chủ trì'}<select name={role} defaultValue={draft.info?.[role]||(i?'':who)}>{!!i&&<option value="">Chưa chọn</option>}{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>)}</div>
 <label>Nhắc trước<select name="alarm" defaultValue={draft.info?.alarm??30}>{[0,15,30,60,1440].map(n=><option key={n} value={n}>{n===1440?'1 ngày':n?n+' phút':'Không nhắc'}</option>)}</select></label>
 <small>Nhập tệp lịch vào lịch cá nhân để nhận nhắc khi đã đóng phần mềm.</small></>:<>
 <label>Thư mục<select value={dest} onChange={e=>{store(e.target.value);if(e.target.value==='Tài liệu cá nhân')invite([])}}>{folders.filter(x=>x!=='Biên bản họp').map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Liên kết HTTPS (nếu có)<input type="url" name="detail" defaultValue={draft.detail}/></label></>}
 {dest!=='Tài liệu cá nhân'&&<section className="invite"><h3>{kind==='meeting'?'Thành phần tham gia':'Chia sẻ với'} · {guests.length} người được chọn</h3>
 <p>{name(who)} · Người tạo{kind==='meeting'?' · Chủ trì và thư ký tự động được mời.':''}</p>
 {dirError||(!people.length?'Đang tải nhân viên…':!others.length?<p>Chưa có tài khoản nhân viên khác. Quản trị viên có thể cấp tài khoản tại mục Quản trị nhân viên.</p>:<>
 <input type="search" placeholder="Tìm tên hoặc tổ…" value={q} onChange={e=>search(e.target.value)}/>
 <div className="hub-tools">{['',...new Set(others.map(p=>p.department).filter(Boolean))].map(team=>{
 const ids=others.filter(p=>!team||p.department===team).map(p=>p.id)
 return <button key={team} type="button" aria-pressed={ids.every(id=>guests.includes(id))} onClick={()=>group(ids)}>{team||'Toàn khoa'}</button>})}</div>
 <div className="roster">{selected.map(p=><label key={p.id}><input type="checkbox" checked={guests.includes(p.id)} onChange={()=>group([p.id])}/>{p.name} · {p.department}</label>)}</div></>)}
 {kind==='meeting'&&<label>Khách ngoài hệ thống · chỉ ghi danh<textarea name="external" maxLength={1800} placeholder="Họ tên, đơn vị, vai trò" defaultValue={draft.info?.external}/></label>}</section>}
 <label>Tài liệu đính kèm · tối đa 3 MB<input type="file" name="file" accept=".docx,.xlsx,.pptx,.pdf,.jpg,.jpeg,.png"/></label>
 <small>{draft.info?.filename?'Giữ tệp hiện tại nếu không chọn tệp thay thế. ':''}Chỉ những người được chia sẻ mới có quyền xem trong phần mềm. Quyền của liên kết ngoài do nơi chứa tệp quản lý.</small>
 {kind==='meeting'&&<label>Biên bản và kết luận<textarea name="minutes" rows={4} maxLength={10000} defaultValue={draft.info?.minutes}/></label>}
 <footer>{error&&<p role="alert">{error}</p>}<button type="button" disabled={busy} onClick={()=>edit(null)}>Đóng</button><button disabled={busy||!people.length} className="primary"><Check/> {busy?'Đang lưu…':'Lưu'}</button></footer></form></dialog>}
 </main>
}
