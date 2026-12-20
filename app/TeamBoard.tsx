'use client'
import {useState} from 'react'
import {assess,fmt,cells,labels,conclusion,type Board,type Measure} from '../lib/team-performance'
import {normalized} from '../lib/matrix'
export type Row=Record<string,unknown>
export function identify(name:string){
 const n=normalized(name).replace(/^to /,'')
 return /^(cssd|khu khuan . tiet khuan|xu ly dung cu|dung cu)$/.test(n)?'cssd':/^(vsmt|ve sinh moi truong)$/.test(n)?'vsmt':/^do vai/.test(n)?'linen':/^giam sat/.test(n)?'monitor':''
}
export function indicators(row:Row,old?:Row):Measure[]{
 function make(label:string,unit:string,key:string,base?:string):Measure{
  function read(r?:Row){
   if(r?.[key]==null||!Number.isFinite(+String(r[key])))return null
   const v=Number(r[key])
   return !base?v:Number(r[base])>0?v*100/Number(r[base]):null
  }
  return {label,unit,value:read(row),previous:read(old),basis:base&&row[key]!=null?String(row[key])+' / '+String(row[base]):''}
 }
 return [make('Giao việc','việc','taskCount'),make('Hoàn thành','%','completedTasks','taskCount'),make('Quá hạn','việc','overdueTasks'),make('Giám sát','phiếu','checklistCount'),make('Tuân thủ','%','checklistPass','checklistApplied'),make('Vi phạm','lượt','violationCount')]
}
export function TeamBoard({board,choices,choose,load,include,toggle}:{board:Board;choices:string[];choose:(v:string)=>void;load?:()=>Promise<string>;include:boolean;toggle:()=>void}){
 const [msg,say]=useState(''),[busy,lock]=useState(false)
 const {team,metrics}=board
 return <section style={{padding:'14px 0',borderBottom:'1px solid #bfd2ec'}}>
 <h2>Hiệu suất công việc · {team}</h2>
 <div className="studio-picks">{choices.map(v=><button key={v} aria-pressed={team===v} onClick={()=>choose(v)}>{identify(v)==='cssd'?'CSSD · '+v:v}</button>)}</div>
 <p>{board.period} {board.prior&&' · Đối chiếu '+board.prior}</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(136px,1fr))',gap:8}}>{metrics.slice(0,6).map(m=><a key={m.label} href="#teamNumbers" style={{borderRadius:10,padding:12,background:'#edf5ff',color:'#123e6e',textDecoration:'none'}}>{m.label}<strong style={{display:'block',fontSize:21,color:m.label==='Quá hạn'&&m.value?'#ae3424':'#135db3'}}>{fmt(m.value)} {m.unit}</strong></a>)}</div>
 <div className="nk-tools">{load&&<button disabled={busy} onClick={async()=>{lock(true);say('Đang đọc…');try{say(await load())}catch(e){say(String(e))}finally{lock(false)}}}>Đọc chỉ số Google Sheets</button>}
 <label><input type="checkbox" checked={include} onChange={toggle}/> Ghép bảng hiệu suất vào báo cáo xuất</label></div>
 <p role="status">{msg}</p>
 <div id="teamNumbers" style={{overflowX:'auto'}}><table style={{width:'100%',minWidth:630,textAlign:'left',borderCollapse:'collapse'}}><thead style={{background:'#133e6b',color:'white'}}><tr>{labels.map(l=><th style={{padding:9}} key={l}>{l}</th>)}</tr></thead>
 <tbody>{metrics.map((m,i)=><tr key={i}>{cells(m).map((v,j)=><td style={{padding:9,borderBottom:'1px solid #ccdbea',color:j===6&&assess(m).miss?'#d35221':undefined}} key={j}>{typeof v==='number'?fmt(v):v}{!j&&m.basis&&<small> · {m.basis}</small>}</td>)}</tr>)}</tbody></table></div>
 <small>Chênh lệch tỷ lệ theo điểm phần trăm. Dấu — khi thiếu dữ liệu hoặc mẫu số bằng 0. Chỉ tiêu áp dụng cho cả kỳ đã chọn, độc lập với điểm KPI.</small>
 <p><b>Kết luận và hướng khắc phục</b> · {conclusion(metrics)}</p></section>
}
