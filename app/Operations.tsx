'use client'
import {useState,useMemo,useRef,useEffect} from 'react'
import {operations,comparison,scoreTable,format,pareto,type Row} from '../lib/operations'
import {chapters,type Report} from '../lib/management-report'
import {keys,type Packet} from '../lib/team-script'
import type {ThemeKey} from '../lib/slide-design'
import {ScriptLinks} from './TeamScripts'
import './operations.css'

const stages=['Bản nháp','Chờ duyệt','Đã duyệt','Đã chốt','Lưu trữ']
const endpoint='/api/report/editions'
export async function editions(query='',body?:Row){
 const r=await fetch(endpoint+query,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 const d=await r.json()
 if(!r.ok)throw Error(d.error||'Chưa đọc được phiên bản')
 return d
}
function listing(r:Row){
 return [r.title||r.issue||r.formName||r.errorName||r.content||r.name||r.id,r.department,r.assignee||r.owner||r.person,r.deadline||r.endDate||r.toDate||r.date,r.status||r.approvalStatus,r.total!=null?'KPI '+r.total:'',r.applied!=null?'Đạt '+r.pass+'/'+r.applied:'',r.action].filter(Boolean).join(' · ')
}
function Details({rows}:{rows:Row[]}){
 const [limit,more]=useState(25)
 return <><ol>{rows.slice(0,limit).map((r,i)=><li key={i}>{listing(r)}</li>)}</ol>{!rows.length&&<p>Không có dòng phù hợp.</p>}{rows.length>limit&&<button onClick={()=>more(limit+25)}>Xem thêm · {limit}/{rows.length}</button>}</>
}
function Preview({report}:{report:Report}){
 return <article className="op-paper"><h2>Báo cáo điều hành KSNK</h2><p>{report.scope} · {report.period} · {report.comparison}</p>
 {report.chapters.map((c,i)=><section key={i}><h3>{c.title}</h3>
 {c.rows.length?<div className="op-scroll"><table><thead><tr>{c.headers.map((h,j)=><th key={j}>{h}</th>)}</tr></thead><tbody>{c.rows.map((r,k)=><tr key={k}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>:<p>Chưa có dữ liệu.</p>}
 {c.note&&<p>{c.note}</p>}{c.action&&<p><b>Kiến nghị</b> · {c.action}</p>}</section>)}</article>
}
export default function Operations({data,scope,period,query,theme,admin,mode,packet}:{data:Row;scope:string;period:string;query:string;theme:ThemeKey;admin:boolean;mode:string;packet?:Packet}){
 const {from,to,department,person}=data.filters
 const [other,compare]=useState<Row>(),[kind,choose]=useState('elapsed'),[a,start]=useState(''),[b,end]=useState('')
 const [selected,pick]=useState(-1),[expanded,expand]=useState(false),[busy,lock]=useState(false),[msg,say]=useState('')
 const [note,write]=useState(''),[preview,view]=useState(false),[packets,attach]=useState<Record<string,Packet|undefined>>({})
 const [history,show]=useState<Row[]>([]),[saved,open]=useState<Row>(),[offset,page]=useState(0),[sources,load]=useState(false)
 const controller=useRef<AbortController|null>(null)
 useEffect(()=>()=>controller.current?.abort(),[])
 const now=useMemo(()=>operations(data),[data]),past=useMemo(()=>other?operations(other):undefined,[other])
 const scores=scoreTable(now,past)
 const all=packet?[packet]:Object.values(packets).filter((p):p is Packet=>!!p)
 const make=():Report=>({scope,period,comparison:other?'Đối chiếu '+other.filters.from+' → '+other.filters.to:'Không đối chiếu',chapters:chapters({...data,priorMatrices:other?.formMatrices},now,past,all,note)})
 async function run(fn:()=>Promise<void>){lock(true);say('');try{await fn()}catch(e){say(String(e))}finally{lock(false)}}
 async function fetchPeriod(){
  const dates=kind==='manual'?{from:a,to:b}:comparison(from,to,kind)
  if(!dates.from||!dates.to||dates.from>dates.to||dates.to>=from)throw Error('Chọn kỳ đối chiếu kết thúc trước kỳ hiện tại.')
  const params=new URLSearchParams(query)
  params.set('from',dates.from);params.set('to',dates.to)
  controller.current?.abort()
  controller.current=new AbortController()
  const res=await fetch('/api/modules?'+params,{signal:controller.current.signal,cache:'no-store'})
  const d=await res.json()
  if(!res.ok||!d.ok||data.canExport&&!d.canExport||['department','person'].some(f=>(d.filters[f]||'')!==(data.filters[f]||'')))throw Error('Không thể so sánh trong phạm vi quyền này.')
  compare(d)
 }
 async function download(ext:string){
  const {generate}=await import('../lib/management-export')
  const blob=await generate(saved?.payload||make(),ext,theme)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download='KSNK-'+(saved?.id||from+'-'+to)+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 async function refresh(index=0){const rows=await editions('?offset='+index);show(rows);page(index)}
 async function archive(parent?:Row){
  const row=await editions('',parent?{kind:'report',parent:parent.id,stage:parent.stage+1}:{kind:'report',name:scope+' · '+period,payload:{...make(),filters:data.filters,version:1,generated:new Date().toISOString()}})
  await refresh();open(await editions('?id='+row.id));view(true);say('Đã lưu · '+stages[row.stage])
 }
 const errors=useMemo(()=>pareto(data.formMatrices||[]),[data])
 const old=useMemo(()=>new Set(pareto(other?.formMatrices||[]).map(v=>v.key)),[other])
 return <section className="op-center panel-card">
 <div className="op-title"><div><small>KSNK 115　/　ĐIỀU HÀNH</small><h2>{scope}</h2>{period}</div>
 <div className="op-tools"><select aria-label="Kỳ đối chiếu" value={kind} disabled={busy} onChange={e=>{choose(e.target.value);compare(undefined)}}>
 <option value="elapsed">Cùng số ngày tháng trước</option><option value="previous">Kỳ liền trước</option><option value="year">Cùng kỳ năm trước</option><option value="equal">Cùng số ngày liền trước</option><option value="manual">Tự chọn</option></select>
 {kind==='manual'&&<><input type="date" aria-label="Đối chiếu từ" value={a} onChange={e=>{start(e.target.value);compare(undefined)}}/><input type="date" aria-label="Đối chiếu đến" value={b} onChange={e=>{end(e.target.value);compare(undefined)}}/></>}
 <button disabled={busy} onClick={()=>other?compare(undefined):run(fetchPeriod)}>{other?'Bỏ so sánh':'So sánh'}</button></div></div>
 {other&&<p>Đối chiếu {other.filters.from} → {other.filters.to}. Chênh lệch tỷ lệ tính bằng điểm phần trăm.</p>}
 <div className="op-grid">{now.items.map((m,i)=>i>=8&&!expanded&&mode!=='improve'?null:mode==='improve'&&i<19?null:
 <button type="button" key={m.label} aria-pressed={i===selected} onClick={()=>pick(i===selected?-1:i)}><span>{m.label}</span>
 <strong>{format(m.value,m.unit)}</strong>
 {other&&<small style={{color:scores[i].signal>0?'#07805d':scores[i].signal<0?'#c14024':undefined}}>Trước {scores[i].cells[2]} · {scores[i].cells[3]}</small>}</button>)}</div>
 {mode!=='improve'&&<button onClick={()=>expand(!expanded)}>{expanded?'Thu gọn chỉ số':'Xem đủ '+now.items.length+' chỉ số'}</button>}
 {selected>=0&&<section><h3>{now.items[selected].label} · {now.items[selected].rows.length} dòng</h3><Details key={selected} rows={now.items[selected].rows}/></section>}
 <div className="op-summary"><b>Nhận định trong kỳ</b><p>{now.text}</p><b>Đề xuất</b> · {now.action}</div>
 <small>Trạng thái tại thời điểm xem. Chờ duyệt và quá hạn có thể trùng nhóm công việc. Tỷ lệ đúng hạn chỉ tính trên các việc đã được phân loại. Còn {now.unclassified} việc hoàn thành chưa xác định đúng hay trễ hạn. Dấu — là chưa đủ dữ liệu.</small>
 <details open={mode==='improve'}><summary>Theo dõi chuyển tiếp và khắc phục · {now.urgent.length} quá hạn</summary>
 <h4>Khắc phục quá hạn</h4><Details rows={now.urgent}/><h4>Tồn tại trước kỳ còn mở</h4><Details rows={data.carryIssues||[]}/><h4>Công việc ngoài kỳ còn mở</h4><Details rows={data.carryTasks||[]}/></details>
 <details open={mode==='checks'}><summary>Pareto · {errors.length} tiêu chí chưa đạt {other?' · '+errors.filter(r=>old.has(r.key)).length+' tiêu chí cũng gặp ở kỳ đối chiếu':''}</summary>
 <p>Thứ tự theo số lỗi, không phản ánh mức độ ảnh hưởng. Cần xác minh từng trường hợp trước khi kết luận tái phạm.</p>
 {errors.map((r,i)=><div key={r.key} className="op-error">{i+1}. {r.code} · {r.label} {old.has(r.key)&&<b> · Gặp ở cả hai kỳ</b>}<div><meter min={0} max={100} value={r.share||0}/> {r.count} lượt · {format(r.share,'%')} · Tích lũy {format(r.cumulative,'%')}</div></div>)}</details>
 {!department&&!person&&<><button onClick={()=>load(!sources)}>Nguồn Apps Script các tổ · {all.length} đã ghép</button>{sources&&keys.map(k=><ScriptLinks key={k} team={k} from={from} to={to} packet={packets[k]} onChange={v=>attach(prev=>({...prev,[k]:v}))}/>)}</>}
 <details><summary>Nhận xét của người lập báo cáo</summary><textarea value={note} rows={3} maxLength={1400} placeholder="Bổ sung nội dung cần quyết định tại giao ban" onChange={e=>write(e.target.value)}/></details>
 {data.canExport&&<div className="op-tools"><button hidden id="op-launch" onClick={()=>{view(true);requestAnimationFrame(()=>document.getElementById('op-export')?.scrollIntoView({block:'center'}))}}/><button id="op-export" onClick={()=>{open(undefined);view(!preview||!!saved)}}>{preview&&!saved?'Đóng xem trước':'Xem trước 12 chương'}</button>
 {preview&&<>{['pptx','xlsx','docx'].map((ext,i)=><button key={ext} disabled={busy} onClick={()=>run(()=>download(ext))}>{['PowerPoint điều hành','Excel','Word'][i]}</button>)}<button onClick={()=>window.print()}>In / PDF</button></>}
 {admin&&<><button disabled={busy} onClick={()=>run(()=>archive())}>Lưu bản nháp mới</button><button disabled={busy} onClick={()=>run(()=>refresh())}>Lịch sử báo cáo</button></>}</div>}
 <p role="status">{busy?'Đang xử lý…':msg}</p>
 {admin&&history.length>0&&<details open><summary>Phiên bản đã ghi · Quản trị viên</summary>
 {history.map(h=><button key={h.id} onClick={()=>run(async()=>{open(await editions('?id='+h.id));view(true)})}>{stages[h.stage]} · {h.name} · {new Date(h.created_at).toLocaleString('vi-VN')}</button>)}
 {offset>0&&<button onClick={()=>run(()=>refresh(offset-20))}>Trước</button>}{history.length===20&&<button onClick={()=>run(()=>refresh(offset+20))}>Sau</button>}</details>}
 {saved&&<div className="op-summary">Đang xem bản lưu · {saved.name} · {stages[saved.stage]} {saved.stage<4&&<button disabled={busy} onClick={()=>{if(confirm('Chuyển phiên bản đã chọn sang '+stages[saved.stage+1]+'?'))void run(()=>archive(saved))}}>Chuyển sang {stages[saved.stage+1]}</button>}<button onClick={()=>{open(undefined);view(false)}}>Về kỳ đang xem</button></div>}
 {preview&&<Preview report={saved?.payload||make()}/>}
 </section>
}
