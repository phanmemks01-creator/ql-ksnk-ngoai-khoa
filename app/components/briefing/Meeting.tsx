'use client'
import {useState} from 'react'
import {ArrowRight,Download,PencilLine,ChevronLeft,ChevronRight} from 'lucide-react'
import type {Card} from '../../../lib/meeting-cards'
import {pagesOf,drawDeck,layout} from '../../../lib/meeting-deck'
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
 {draft===null&&<button type="button" onClick={()=>edit(card.note)}><PencilLine size={14}/>{card.saved?'Sửa':'Chỉnh sửa gợi ý'}</button>}</div>
 {draft===null?<p>{card.note}</p>:<>
 <textarea aria-label={'Kết luận '+card.title} rows={4} value={draft} disabled={busy} onChange={e=>edit(e.target.value)}/>
 <div><button type="button" disabled={busy} onClick={()=>{edit(null);warn(false)}}>Hủy</button><button className="mc-primary" type="button" disabled={busy||!draft.trim()} onClick={submit}>{busy?'Đang lưu…':'Lưu kết luận'}</button></div>
 {error&&<small role="alert">Chưa lưu được. Hãy kiểm tra quyền và thử lại.</small>}</>}
 </footer>
}
function Panel({card,save,open,charts}:{charts?:boolean;card:Card;save?:Save;open?:(c:Card)=>void}){
 const [all,toggle]=useState(false)
 const limit=open&&!all?6:card.items.length
 return <article className="mc-card"><header><h4>{card.title}</h4><b style={{background:'#'+(card.color||'18447F')}}>{card.badge}</b></header>
 <p>{card.summary}</p>
 {card.region==='matrix'&&card.items.some(a=>a.ratio!=null)&&<h5>Tỷ lệ đạt theo khu vực</h5>}
 <div className="mc-lines">
 {card.completion!=null&&<div className="mc-ring" style={{background:'conic-gradient(#197f60 '+100*card.completion+'%,#e5ebf5 0)'}}><strong>{card.badge}</strong></div>}
 {card.id==='overview'&&<div className="mc-counts">{card.items.map(a=><div key={a.label}><span>{a.label}</span><b style={{color:'#'+a.color}}>{a.detail}</b></div>)}</div>}
 {!!card.mix?.length&&<><div className="mc-track">{card.mix.map(m=><span key={m.label} style={{flex:m.ratio,background:'#'+m.color}}/>)}</div>{card.mix.map(m=><div key={m.label} className="mc-slice"><i style={{background:'#'+m.color}}/>{m.label}<b>{m.detail}</b></div>)}</>}
 {(card.id==="overview"||charts&&card.mix?.length?[]:card.items.slice(0,limit)).map((a,i)=><div key={i}>
 {card.region==='matrix'&&a.alert&&!card.items[i-1]?.alert&&<h5>Tiêu chí chưa đạt nhiều nhất</h5>}
 {a.ratio!=null?<div className="mc-bar"><span>{a.label}</span><b style={{color:'#'+a.color}}>{a.detail}</b><i><em style={{width:a.ratio*100+'%',background:'#'+a.color}}/></i></div>:
 <div className={'mc-item'+(card.mix?.length?' mc-timeline':'')+(a.alert?' mc-alert':'')}><strong>{a.label}</strong><small>{a.detail}</small></div>}
 </div>)}</div>
 {open&&card.items.length>6&&!(charts&&card.mix?.length)&&<button type="button" className="mc-go" onClick={()=>toggle(!all)}>{all?'Thu gọn':'Xem tất cả ('+card.items.length+')'}</button>}
 {open&&<button className="mc-go" type="button" onClick={()=>open(card)}>Xem chi tiết <ArrowRight size={14}/></button>}
 {save?<Note card={card} save={save}/>:card.note&&<footer className="mc-note"><strong>Kết luận</strong><p>{card.note}</p></footer>}
 </article>
}
export function Board({cards,save,open,period,scope,charts}:{charts:boolean;cards:Card[];save:Save;open:(c:Card)=>void;period:string;scope:string}){
 const [empty,expand]=useState(false)
 const visible=cards.filter(c=>empty||!c.empty||c.saved)
 return <section className="mc-wrap">
 <div className="mc-brand"><b>115</b><div><strong>BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN</strong><small>Khoa Kiểm soát nhiễm khuẩn</small></div><div><strong>{scope}</strong><small>{period}</small></div></div>
 <div className="mc-grid">{visible.map(card=><Panel key={card.id} card={card} charts={charts} save={save} open={open}/>)}</div>
 {!visible.length&&<p>Chưa có số liệu cho nội dung đã chọn.</p>}
 {cards.some(c=>c.empty&&!c.saved)&&<button type="button" onClick={()=>expand(!empty)}>{empty?'Ẩn mục trống':'Hiện mục chưa có số liệu'}</button>}
 </section>
}
export function CompactExport({cards,period,scope}:{cards:Card[];period:string;scope:string}){
 const [skip,set]=useState(()=>cards.filter(c=>c.empty&&!c.saved).map(c=>c.id)),[page,go]=useState(0),[busy,lock]=useState(false),[error,warn]=useState('')
 const [columns,cols]=useState(2),[draft,edit]=useState<Record<string,string>>({}),[order,move]=useState(cards.map(c=>c.id))
 const sorted=Array.from(new Set([...order,...cards.map(c=>c.id)])).flatMap(id=>cards.filter(c=>c.id===id))
 const selected=sorted.filter(c=>!skip.includes(c.id)).map(c=>({...c,note:draft[c.id]??c.note})),pages=pagesOf(selected,columns)
 const index=Math.min(page,pages.length-1)
 async function download(){
  lock(true);warn('')
  try{const {default:Pptx}=await import('pptxgenjs');const ppt=new Pptx();drawDeck(ppt,pages,scope,period)
   await ppt.writeFile({fileName:'Giao-ban-115-'+period.replaceAll('/','-')+'.pptx'})}
  catch{warn('Không tạo được PowerPoint. Hãy thử lại.')}finally{lock(false)}
 }
 return <section className="mc-wrap mc-export">
 <div className="mc-tools"><strong>{selected.length} mục · {pages.length} trang trình chiếu</strong><button className="mc-primary" type="button" disabled={!pages.length||busy} onClick={download}><Download size={16}/>{busy?'Đang tạo…':'Tải PowerPoint'}</button></div>
 <div className="mc-tools"><label>Tối đa <select value={columns} onChange={e=>{cols(Number(e.target.value));go(0)}}>{[1,2,3].map(n=><option key={n} value={n}>{n} mục / trang</option>)}</select></label><button type="button" onClick={()=>set([])}>Chọn tất cả</button><small>Mục dài tự tách trang. Chỉnh sửa tại đây chỉ áp dụng cho bản xuất.</small></div>
 <details><summary>Chọn mục đưa vào PowerPoint</summary>{sorted.map((c,j)=><label key={c.id}><input type="checkbox" disabled={busy} checked={!skip.includes(c.id)} onChange={()=>{set(skip.includes(c.id)?skip.filter(x=>x!==c.id):[...skip,c.id]);go(0)}}/>{c.title}<button type="button" disabled={!j} onClick={e=>{e.preventDefault();const ids=sorted.map(a=>a.id);ids.splice(j,1);ids.splice(j-1,0,c.id);move(ids)}}>↑ Lên</button></label>)}</details>
 {pages.length>0&&<><div className="mc-tools"><button type="button" disabled={!index} onClick={()=>go(index-1)}><ChevronLeft size={16}/>Trước</button>Trang {index+1} / {pages.length}<button type="button" disabled={index+1===pages.length} onClick={()=>go(index+1)}>Sau<ChevronRight size={16}/></button></div>
 <div className="deck-studio"><div className="deck-nav">{pages.map((p,i)=><button key={i} type="button" aria-pressed={index===i} onClick={()=>go(i)}>{i+1} · {p[0].title}</button>)}</div>
 <div style={{containerType:'inline-size',background:'white',position:'relative',aspectRatio:'16/9',border:'1px solid #ccd9ea'}}>{layout(pages[index],scope,period,(index+1)+'/'+pages.length).map((p,i)=><div key={i} style={{position:'absolute',display:'flex',alignItems:'center',left:p.x/9.6+'%',top:p.y/5.4+'%',width:p.w/9.6+'%',height:p.h/5.4+'%',background:p.bg?'#'+p.bg:undefined,color:'#'+(p.color||'16355A'),fontFamily:'Arial',fontSize:(p.size||12)/9.6+'cqw',fontWeight:p.bold?700:400,lineHeight:1.05,overflowWrap:'anywhere'}}>{p.src?<img src={p.src} alt="Biểu đồ phiếu giám sát" style={{width:'100%',height:'100%'}}/>:p.text}</div>)}</div>
 <div>{pages[index].map(c=><label key={c.id}>{c.title}<textarea style={{width:'100%',minHeight:120}} value={draft[c.id]??cards.find(x=>x.id===c.id)?.note??''} onChange={e=>edit({...draft,[c.id]:e.target.value})}/></label>)}</div></div></>}
 {error&&<p role="alert">{error}</p>}
 </section>
}
