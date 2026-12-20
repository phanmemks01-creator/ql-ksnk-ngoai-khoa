'use client'
import {useEffect,useState} from 'react'
import {keys,sample,units,validPackage,validatePacket,type Unit,type Packet,type Package} from '../lib/team-script'
const endpoint='/api/report/scripts'
const empty:Package={url:'',sheet:'',code:'',html:'',enabled:false}
export function ScriptSettings(){
 const [team,set]=useState<Unit>('cssd')
 const [cfg,edit]=useState(empty),[version,rev]=useState<string|null>(null),[busy,lock]=useState(false),[msg,say]=useState(''),[dirty,mark]=useState(false),[file,pick]=useState<'code'|'html'>('code'),[loaded,ready]=useState(false)
 useEffect(()=>{
  let live=true
  lock(true);ready(false);edit(empty);mark(false);say('')
  fetch(endpoint+'?config=1&key='+team,{cache:'no-store'}).then(async r=>{
   const d=await r.json();if(!r.ok)throw Error(d.error)
   if(live){rev(d.version);edit(d.config||{...empty,sheet:d.sheet||''});ready(true)}
  }).catch(e=>{if(live)say(String(e))}).finally(()=>{if(live)lock(false)})
  return ()=>{live=false}
 },[team])
 function change(p:Partial<Package>){edit({...cfg,...p});mark(true);say('Chưa lưu thay đổi.')}
 async function save(){
  if(!validPackage(cfg)){say('Kiểm tra link Sheet, URL Web App /exec và nội dung hai tệp. Mỗi tệp tối đa 250.000 ký tự.');return}
  lock(true)
  try{
   const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:team,version,config:cfg})})
   const d=await r.json();if(!r.ok)throw Error(d.error)
   rev(d.version);mark(false);say(cfg.enabled?'Đã lưu và bật liên kết của tổ.':'Đã lưu bản nháp, chưa bật liên kết.')
  }catch(e){say(String(e))}finally{lock(false)}
 }
 return <section className="panel-card"><h2>Tập lệnh báo cáo từng tổ</h2>
 <div className="studio-picks">{keys.map(k=><button key={k} disabled={busy} aria-pressed={k===team} onClick={()=>{if(k!==team&&(!dirty||confirm('Bỏ thay đổi chưa lưu của tổ này?')))set(k)}}>{units[k]}</button>)}</div>
 <fieldset disabled={!loaded||busy} style={{border:0,minWidth:0,padding:0}}>
 <h3>{units[team]}</h3>
 <label className="form-field">Đường dẫn Google Sheets<input value={cfg.sheet} placeholder="https://docs.google.com/spreadsheets/d/…" onChange={e=>change({sheet:e.target.value.trim()})}/></label>
 <label className="form-field">Ứng dụng web Apps Script<input value={cfg.url} placeholder="https://script.google.com/macros/s/…/exec" onChange={e=>change({url:e.target.value.trim()})}/></label>
 <p>Nhập mã riêng hoặc tạo mẫu trống. Chỉnh hàm phanTich theo bảng của tổ. Tên cột, số liệu, biểu đồ, kết luận và hành động do tập lệnh quyết định.</p>
 <div className="nk-tools">
 <button disabled={!!(cfg.code||cfg.html)} onClick={()=>change({...sample(team,cfg.sheet),url:cfg.url})}>Tạo hai tệp mẫu</button>
 {(['code','html'] as const).map(k=><button key={k} aria-pressed={file===k} onClick={()=>pick(k)}>{k==='code'?'Code.gs':'Index.html'} · {cfg[k].length}</button>)}
 <button onClick={async()=>{try{await navigator.clipboard.writeText(cfg[file]);say('Đã sao chép tệp đang chọn.')}catch{say('Chọn nội dung và nhấn Ctrl+C.')}}}>Sao chép</button></div>
 <textarea aria-label={file==='code'?'Code.gs':'Index.html'} spellCheck={false} style={{width:'100%',minHeight:280,fontFamily:'monospace',padding:12,background:'#102b48',color:'#ecf6ff'}} value={cfg[file]} onChange={e=>change({[file]:e.target.value})}/>
 <p>Lưu tại đây để quản lý phiên bản đang dùng. Mã chạy ở Google. Dán hai tệp vào Apps Script của tổ, triển khai ứng dụng web với quyền người truy cập, giới hạn người xem, rồi nhập URL /exec. Khi đổi mã cần cập nhật cả bản triển khai Google. Không lưu khóa hoặc mật khẩu.</p>
 <label><input type="checkbox" checked={cfg.enabled} onChange={e=>change({enabled:e.target.checked})}/> Bật trong báo cáo tổ</label>
 <button onClick={save}>Lưu cấu hình tổ</button></fieldset>
 <p role="status">{busy?'Đang xử lý…':msg}</p></section>
}
export function ScriptLinks({team,from,to,packet,onChange}:{team?:string;from:string;to:string;packet?:Packet;onChange:(p?:Packet)=>void}){
 const [url,link]=useState(''),[raw,input]=useState(''),[msg,say]=useState(''),[busy,lock]=useState(false)
 const key=team as Unit
 useEffect(()=>{
  let live=true
  if(keys.includes(key))fetch(endpoint+'?key='+key,{cache:'no-store'}).then(async r=>{
   if(!r.ok){if(live&&r.status!==403)say('Không đọc được cấu hình tổ.');return}
   const d=await r.json()
   if(live&&d.url)link(d.url+'?'+new URLSearchParams({from,to,team:key}))
  }).catch(()=>{if(live)say('Không đọc được cấu hình tổ.')})
  return ()=>{live=false}
 },[key,from,to])
 if(!keys.includes(key))return <p className="muted">Chọn một bộ phận để ghép báo cáo riêng của tổ.</p>
 if(!url)return msg?<p>{msg}</p>:null
 function accept(text:string){
  try{const data=validatePacket(JSON.parse(text),key,from,to);onChange(data);input('');say('Đã ghép '+data.blocks.length+' bảng cho kỳ đang xem. Mở Xuất PowerPoint để kiểm tra.')}
  catch(e){say(e instanceof SyntaxError?'Cần dữ liệu JSON do tập lệnh trả về.':String(e))}
 }
 async function read(){
  lock(true);say('Đang đọc…')
  try{
   const r=await fetch(url+'&format=json',{credentials:'omit',signal:AbortSignal.timeout(12000),cache:'no-store'})
   if(!r.ok||!r.headers.get('content-type')?.includes('json'))throw Error()
   const text=await r.text();if(text.length>500000)throw Error()
   accept(text)
  }catch{say('Google chưa cho phép đọc trực tiếp. Mở báo cáo tổ, sao chép kết quả JSON rồi dán bên dưới. Giữ nguyên quyền riêng tư của bảng.')}finally{lock(false)}
 }
 return <section className="panel-card"><h2>Báo cáo riêng · {units[key]}</h2>
 <div className="nk-tools"><a href={url} target="_blank" rel="noreferrer">Mở báo cáo tổ ↗</a><button disabled={busy} onClick={read}>Đọc và ghép báo cáo</button>{packet&&<button disabled={busy} onClick={()=>{onChange();say('Đã gỡ khỏi kỳ đang xem.')}}>Gỡ khỏi bản xuất</button>}</div>
 <details><summary>Nhập kết quả từ Apps Script có yêu cầu đăng nhập</summary>
 <textarea aria-label="Kết quả JSON" style={{width:'100%'}} maxLength={500000} rows={3} value={raw} onChange={e=>input(e.target.value)}/><button disabled={busy} onClick={()=>accept(raw)}>Ghép kết quả</button></details>
 <p role="status">{msg}</p>
 {packet?.blocks.map((b,i)=><article key={i}><h3>{b.title}</h3><div style={{overflowX:'auto'}}><table style={{width:'100%'}}><thead><tr>{b.columns.map((c,j)=><th key={j}>{c}</th>)}</tr></thead><tbody>{b.rows.map((r,j)=><tr key={j}>{r.map((v,k)=><td key={k}>{v}</td>)}</tr>)}</tbody></table></div><p><b>Kết luận và phân tích</b> · {b.analysis}</p><p><b>Hướng khắc phục</b> · {b.action}</p></article>)}</section>
}
