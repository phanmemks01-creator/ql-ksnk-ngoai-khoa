'use client'
import {useState} from 'react'
import {ArrowRight,Download,PencilLine,ChevronLeft,ChevronRight} from 'lucide-react'
import type {Card,Layout} from '../../../lib/meeting-cards'
import {pagesOf,drawDeck} from '../../../lib/meeting-deck'
import './meeting.css'

type Save=(c:Card,value:string)=>Promise<boolean>
export function Note({card,save}:{card:Card;save:Save}){
 const [draft,edit]=useState<string|null>(null),[busy,lock]=useState(false),[error,warn]=useState(false)
 async function submit(){
  if(!draft?.trim())return
  lock(true);warn(false)
  try{if(await save(card,draft.trim()))edit(null);else warn(true)}catch{warn(true)}finally{lock(false)}
 }
 return <footer className="mc-note"><div><strong>Kết luận</strong>
 {draft===null&&<button type="button" onClick={()=>edit(card.note)}><PencilLine size={14}/>Sửa kết luận</button>}</div>
 {draft===null?<p>{card.note}</p>:<>
 <textarea aria-label={'Kết luận '+card.title} rows={4} value={draft} disabled={busy} onChange={e=>edit(e.target.value)}/>
 <div><button type="button" disabled={busy} onClick={()=>{edit(null);warn(false)}}>Hủy</button><button className="mc-primary" type="button" disabled={busy||!draft.trim()} onClick={submit}>{busy?'Đang lưu…':'Lưu kết luận'}</button></div>
 {error&&<small role="alert">Chưa lưu được. Hãy kiểm tra quyền và thử lại.</small>}</>}
 </footer>
}
export function StylePicker({card,change}:{card:Card;change:(id:string,v:Layout)=>void}){
 return <div className="mc-picker" role="group" aria-label={'Hiển thị '+card.title}>{([['bars','Biểu đồ thanh'],['table','Chi tiết'],['both','Cả hai']] as const).map(([k,label])=><button key={k} type="button" aria-pressed={card.layout===k} onClick={()=>change(card.id,k)}>{label}</button>)}</div>
}
function Panel({card,save,open,charts,change}:{change?:(id:string,v:Layout)=>void;charts?:boolean;card:Card;save?:Save;open?:(c:Card)=>void}){
 return <article className={card.id==='overview'?'mc-card mc-overview':'mc-card'}><header><h4>{card.title}</h4><b style={{color:'#'+(card.color||'18447F')}}>{card.badge}</b></header>
 <p>{card.period&&<b>{card.period} · </b>}{card.summary}</p>
 {change&&card.rows&&<StylePicker card={card} change={change}/>}
 {card.region==='matrix'&&card.items.some(a=>a.ratio!=null)&&<h5>Tỷ lệ đạt theo khu vực</h5>}
 <div className="mc-lines">
 {card.completion!=null&&<div className="mc-ring" style={{background:'conic-gradient(#197f60 '+100*card.completion+'%,#e5ebf5 0)'}}><strong>{card.badge}</strong></div>}
 {card.id==='overview'&&<div className="mc-counts">{card.items.map(a=><div key={a.label}><span>{a.label}</span><b style={{color:'#'+a.color}}>{a.detail}</b></div>)}</div>}
 {!!card.mix?.length&&<><div className="mc-track">{card.mix.map(m=><span key={m.label} style={{flex:m.ratio,background:'#'+m.color}}/>)}</div>{card.mix.map(m=><div key={m.label} className="mc-slice"><i style={{background:'#'+m.color}}/>{m.label}<b>{m.detail}</b></div>)}</>}
 {(card.id==="overview"||charts&&card.mix?.length?[]:card.items).map((a,i)=><div key={i}>
 {card.region==='matrix'&&card.layout!=='table'&&a.alert&&a.detail.startsWith('Chưa đạt')&&!card.items[i-1]?.alert&&<h5>Tiêu chí chưa đạt · theo số lỗi</h5>}
 {card.rows&&a.ratio==null&&!a.detail.startsWith('Chưa đạt')&&(!i||card.items[i-1].ratio!=null||card.items[i-1].detail.startsWith('Chưa đạt'))&&<h5>Chi tiết · {card.rows.length} dòng</h5>}
 {a.ratio!=null?<div className="mc-bar"><span>{a.label}</span><b style={{color:'#'+a.color}}>{a.detail}</b><i><em style={{width:a.ratio*100+'%',background:'#'+a.color}}/></i></div>:
 <div className={'mc-item'+(card.mix?.length?' mc-timeline':'')+(a.alert?' mc-alert':'')}><strong>{a.label}</strong><small>{a.detail}</small></div>}
 </div>)}</div>
 
 {save?<Note card={card} save={save}/>:card.note&&<footer className="mc-note"><strong>Kết luận</strong><p>{card.note}</p></footer>}
 {open&&<button className="mc-go" type="button" onClick={()=>open(card)}>Xem chi tiết <ArrowRight size={14}/></button>}
 </article>
}
export function Board({register,cards,save,open,period,scope,charts,change}:{register:React.ReactNode;change?:(id:string,v:Layout)=>void;charts:boolean;cards:Card[];save:Save;open:(c:Card)=>void;period:string;scope:string}){
 const [empty,expand]=useState(false)
 const overview=cards.find(c=>c.id==='overview'),tasks=cards.find(c=>c.id==='tasks')
 const checks=overview?.items.find(x=>x.label==='Phiếu giám sát')
 const visible=cards.filter(c=>empty||!c.empty||c.saved)
 return <section className="mc-wrap">
 <div className="mc-brand"><b>115</b><div><strong>BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN</strong><small>Khoa Kiểm soát nhiễm khuẩn</small></div><div><strong>{scope}</strong><small>{period}</small></div></div>
 {overview&&<div className="gb-metrics">
 <button type="button" onClick={()=>open(overview)}><b>Hoàn thành</b><strong>{overview.badge}</strong><small>{overview.summary}</small></button>
 {tasks&&<button type="button" onClick={()=>open(tasks)}><b>Tiến độ</b><div className="mc-track">{tasks.mix?.map(a=><span key={a.label} style={{flex:a.ratio,background:'#'+a.color}}/>)}</div><small>{tasks.mix?.map(a=>a.detail.split(' · ')[0]+' '+a.label.toLowerCase()).join(' · ')||'Chưa phát sinh'}</small></button>}
 {checks&&<div><b>Giám sát</b><strong>{checks.detail} phiếu</strong><small>{overview.items.filter(a=>a!==checks).map(a=>a.label+' '+a.detail).join(' · ')}</small></div>}</div>}
 <div className="mc-grid">{visible.map(card=>card.id==='overview'?<Note key={card.id} card={card} save={save}/>:card.id==='tasks'&&!charts?<article className="mc-card" key={card.id}>{register}<Note card={card} save={save}/><button className="mc-go" type="button" onClick={()=>open(card)}>Xem chi tiết và cập nhật →</button></article>:<Panel key={card.id} change={change} card={card} charts={charts} save={save} open={open}/>)}</div>
 {!visible.length&&<p>Chưa có số liệu cho nội dung đã chọn.</p>}
 {cards.some(c=>c.empty&&!c.saved)&&<button type="button" onClick={()=>expand(!empty)}>{empty?'Ẩn mục trống':'Hiện mục chưa có số liệu'}</button>}
 </section>
}
export function CompactExport({cards,period,scope}:{cards:Card[];period:string;scope:string}){
 const [skip,set]=useState(()=>cards.filter(c=>c.empty&&!c.saved).map(c=>c.id)),[page,go]=useState(0),[busy,lock]=useState(false),[error,warn]=useState('')
 const [tables,withTables]=useState(true),[notes,setNotes]=useState<Record<string,string>>({})
 const selected=cards.filter(c=>!skip.includes(c.id)).map(c=>({...c,items:c.plot&&!tables?[]:c.items,note:notes[c.id]??c.note})),pages=pagesOf(selected)
 const index=Math.min(page,pages.length-1)
 async function download(){
  lock(true);warn('')
  try{const {default:Pptx}=await import('pptxgenjs');const ppt=new Pptx();drawDeck(ppt,pages,scope,period)
   await ppt.writeFile({fileName:'Giao-ban-115-'+period.replaceAll('/','-')+'.pptx'})}
  catch{warn('Không tạo được PowerPoint. Hãy thử lại.')}finally{lock(false)}
 }
 return <section className="mc-wrap mc-export">
 <div className="mc-tools"><strong>{selected.length} mục · {pages.length} trang trình chiếu</strong><button className="mc-primary" type="button" disabled={!pages.length||busy} onClick={download}><Download size={16}/>{busy?'Đang tạo…':'Tải PowerPoint theo lựa chọn'}</button></div>
 <p>Giữ cách hiển thị KPI và từng phiếu đã chọn cùng kết luận đã lưu. Danh sách tự chia trang. Các mẫu hiệu suất đã chọn được đưa vào bản xuất. Dùng xuất nâng cao nếu cần ảnh minh chứng.</p>
 {cards.some(c=>c.plot)&&<label><input type="checkbox" checked={tables} onChange={e=>{withTables(e.target.checked);go(0)}}/>Kèm bảng chi tiết của biểu đồ hiệu suất</label>}
 <details><summary>Chọn mục đưa vào PowerPoint</summary>{cards.map(c=><label key={c.id}><input type="checkbox" disabled={busy} checked={!skip.includes(c.id)} onChange={()=>{set(skip.includes(c.id)?skip.filter(x=>x!==c.id):[...skip,c.id]);go(0)}}/>{c.title}</label>)}</details>
 {pages.length>0&&<><div className="mc-tools"><button type="button" disabled={!index} onClick={()=>go(index-1)}><ChevronLeft size={16}/>Trước</button>Trang {index+1} / {pages.length}<button type="button" disabled={index+1===pages.length} onClick={()=>go(index+1)}>Sau<ChevronRight size={16}/></button></div>
 <div className="mc-grid">{pages[index].map((card,i)=>card.plot?<PlotPreview key={i} card={card}/>:<Panel key={i} card={card}/>)}</div></>}
 {selected.some(c=>c.region==='performance')&&<details><summary>Kết luận và kiến nghị cho bản xuất hiệu suất</summary>{selected.filter(c=>c.region==='performance').map(c=><div key={c.id}><strong>{c.title}</strong><textarea rows={3} style={{width:'100%',resize:'vertical'}} aria-label={'Nhận xét '+c.title} value={c.note} onChange={e=>setNotes({...notes,[c.id]:e.target.value})}/></div>)}</details>}
 {error&&<p role="alert">{error}</p>}
 </section>
}

export function PlotPreview({card}:{card:Card}){
 const plot=card.plot
 if(!plot)return null
 const {labels,values,threshold}=plot
 const min=Math.min(0,...values,threshold??0),max=Math.max(0,...values,threshold??0)
 const y=(n:number)=>255-(n-min)*212/(max-min||1)
 const w=720/values.length
 return <div className="gb-plot"><strong>{card.title}</strong>{card.note&&<p>{card.note}</p>}<small>{card.period} · {plot.name}{threshold!=null?' · Định mức '+threshold:''}</small>
 <svg viewBox="0 0 720 300" role="img" aria-label={card.title}>
 <path d={'M0 '+y(0)+'h720'} stroke="#aebdd4"/>
 {plot.type==='line'&&<polyline fill="none" stroke="#1166cc" strokeWidth={2} points={values.map((n,i)=>[(i+.5)*w,y(n)].join(',')).join(' ')}/>}
 {values.map((n,i)=><g key={i}><title>{labels[i]} · {n}</title>
 {plot.type==='line'?<circle cx={(i+.5)*w} cy={y(n)} r={3} fill="#1166cc"/>:<rect x={(i+.18)*w} y={Math.min(y(n),y(0))} width={w*.64} height={Math.abs(y(n)-y(0))} fill="#1166dd" rx="2"/>}
 <text textAnchor="middle" x={(i+.5)*w} y={y(n)+(n<0?13:-6)} fontSize={11}>{n}</text>
 {i%Math.max(1,Math.ceil(values.length/10))===0&&<text x={(i+.5)*w} textAnchor="middle" y={284} fontSize={10}>{labels[i].slice(0,10)}</text>}</g>)}
 {threshold!=null&&<path d={'M0 '+y(threshold)+'h720'} stroke="#e88319" strokeWidth="2" strokeDasharray="6 4"/>}</svg></div>
}
