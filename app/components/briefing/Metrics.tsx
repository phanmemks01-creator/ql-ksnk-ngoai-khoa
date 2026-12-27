'use client'
import {useState} from 'react'
import {CircleCheck,ChartNoAxesColumn,ClipboardCheck} from 'lucide-react'
import type {Snapshot} from '../../../lib/meeting-snapshot'
import './metrics.css'

export function Metrics({data:d}:{data:Snapshot}){
 const [focus,set]=useState('')
 const counts=[d.done,d.doing,d.pending]
 const captions=['Hoàn thành','Đang làm','Chưa bắt đầu']
 const colors=['#078362','#1864cc','#e69215']
 const toggle=(k:string)=>({type:'button' as const,'aria-expanded':focus===k,onClick:()=>set(focus===k?'':k)})
 return <section className="ks-summary" aria-label="Tóm tắt kỳ báo cáo">
 <div className="ks-three">
 <button {...toggle('done')}>
 <span className="ks-caption"><CircleCheck size={19}/>Hoàn thành</span>
 <span className="ks-finish"><strong>{d.done}/{d.total}</strong>
 <span className="ks-donut" style={{background:'conic-gradient(#078362 '+(d.total?360*d.done/d.total:0)+'deg,#e2ebf5 0)'}}><b>{d.progress}</b></span></span>
 <small>{d.total?'Còn '+(d.total-d.done)+' công việc':'Chưa có công việc trong kỳ'}</small>
 </button>
 <button {...toggle('progress')}>
 <span className="ks-caption"><ChartNoAxesColumn size={19}/>Tiến độ</span>
 <span className="ks-meter">{counts.map((n,i)=><span key={i} style={{width:(d.total?100*n/d.total:0)+'%',background:colors[i]}}/>)}</span>
 <span className="ks-key">{counts.map((n,i)=><small key={i}><i style={{background:colors[i]}}/>{n} {captions[i].toLowerCase()}</small>)}</span>
 </button>
 <button {...toggle('checks')}>
 <span className="ks-caption"><ClipboardCheck size={19}/>Giám sát</span>
 <span className="ks-finish"><strong>{d.forms??'—'} phiếu</strong>{d.rate!=='—'&&<b className="ks-rate">Đạt {d.rate}</b>}</span>
 <small>{d.forms===null?'Chưa có dữ liệu':d.forms===0?'Chưa phát sinh trong kỳ':d.warnings==null?'Chưa có số liệu cảnh báo':d.warnings+' loại lỗi cần cảnh báo'}</small>
 </button>
 </div>
 {focus&&<div className="ks-explain" role="status">{focus==='done'?'Đã hoàn thành '+d.done+' trong '+d.total+' công việc. Quá hạn: '+d.overdue+'.':focus==='progress'?captions.map((v,i)=>v+' '+counts[i]).join('  ·  '):'Tiêu chí đạt / áp dụng: '+(d.pass??'—')+' / '+(d.applied??'—')+' · Tỷ lệ đạt: '+d.rate}</div>}
 </section>
}
