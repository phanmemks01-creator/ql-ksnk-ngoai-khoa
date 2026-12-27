'use client'
import {useState,useEffect,useRef} from 'react'
import {LayoutDashboard,ChartColumn,Table2,Maximize2,Minimize2} from 'lucide-react'
import type {Finding} from '../../../lib/report-actions'
import './briefing.css'
export type View='combined'|'charts'|'details'
export function ViewBar({value,change}:{value:View;change:(v:View)=>void}){
 const [full,setFull]=useState(false)
 useEffect(()=>{const sync=()=>setFull(!!document.fullscreenElement);document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[])
 return <div className="bg-view"><div role="group" aria-label="Cách hiển thị báo cáo">
 {([['combined','Tổng hợp',LayoutDashboard],['charts','Biểu đồ',ChartColumn],['details','Chi tiết',Table2]] as const).map(([key,label,Icon])=><button type="button" key={key} aria-pressed={key===value} onClick={()=>change(key)}><Icon size={16}/>{label}</button>)}</div>
 <button type="button" onClick={e=>{const root=e.currentTarget.closest('.report-screen');if(document.fullscreenElement)void document.exitFullscreen();else if(root?.requestFullscreen)void root.requestFullscreen().catch(()=>alert('Trình duyệt không hỗ trợ toàn màn hình.'));else alert('Trình duyệt không hỗ trợ toàn màn hình.')}}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>}{full?'Thu nhỏ':'Trình chiếu'}</button></div>
}
export function Conclusions({items,children}:{items:Finding[];children:React.ReactNode}){
 return <section className="panel-card bg-end"><h3>Kết luận và kiến nghị</h3>
 <p>{items.filter(x=>x.state==='Rà soát').length} mục cần rà soát · {items.filter(x=>x.state==='Chưa đánh giá').length} mục chưa đánh giá</p>
 {items.map(f=><details key={f.id}><summary><b>{f.title}</b> · {f.result}</summary><p>{f.analysis}</p><p><strong>Đề xuất</strong> · {f.action}</p><small>{f.owner} · {f.when} · {f.proof}</small></details>)}{children}</section>
}
export type Series={id:string;title:string;labels:string[];values:number[]}
export function Plots({series,detail,monitor}:{monitor?:React.ReactNode;series:Series[];detail:(id:string)=>void}){
 return <div className="bg-plots">{series.map(s=>s.id==="checklists"&&monitor?<article key={s.id} style={{minWidth:0}}><strong>Giám sát theo kỳ</strong>{monitor}<button type="button" onClick={()=>detail(s.id)}>Mở bảng chi tiết →</button></article>:<Plot key={s.id} item={s} detail={detail}/>)}</div>
}
function Plot({item,detail}:{item:Series;detail:(id:string)=>void}){
 const ref=useRef<HTMLDivElement>(null)
 const [pick,setPick]=useState<number>()
 const [large,zoom]=useState(false)
 const [error,fail]=useState(false)
 const signature=JSON.stringify(item)
 useEffect(()=>{
  const el=ref.current
  if(!el)return
  let dead=false,dispose=()=>{}
  const data:Series=JSON.parse(signature)
  setPick(undefined)
  const observer=new IntersectionObserver(entries=>{
    if(!entries.some(x=>x.isIntersecting))return
    observer.disconnect()
    import('echarts').then(ec=>{
     if(dead)return
     const chart=ec.init(el)
     const resize=new ResizeObserver(()=>chart.resize())
     dispose=()=>{resize.disconnect();chart.dispose()}
     resize.observe(el)
     chart.setOption({tooltip:{trigger:'axis',renderMode:'richText'},grid:{left:12,right:36,bottom:12,top:12,containLabel:true},
      yAxis:{type:'category',inverse:true,data:data.labels,axisLabel:{width:125,overflow:'truncate',color:'#3e526d'}},
      xAxis:{type:'value',minInterval:1,splitLine:{lineStyle:{color:'#e4ecf6'}}},
      dataZoom:data.labels.length>8?[{type:'slider',yAxisIndex:0,startValue:0,endValue:7,width:12,right:3}]:[],
      series:[{type:'bar',barMaxWidth:25,data:data.values.map((value,i)=>({value,itemStyle:{color:/quá hạn|chưa đạt/i.test(data.labels[i])?'#dc2626':/hoàn thành|đã xong/i.test(data.labels[i])?'#16a34a':'#2563eb',borderRadius:[0,5,5,0]}})),label:{show:true,position:'right'}}]})
     chart.on('click',p=>setPick(p.dataIndex))
    }).catch(()=>{if(!dead)fail(true)})
  })
  observer.observe(el)
  return()=>{dead=true;observer.disconnect();dispose()}
 },[signature])
 return <article className={large?'wide':''}><header><strong>{item.title}</strong><button type="button" aria-label={large?'Thu nhỏ':'Phóng to'} onClick={()=>zoom(!large)}>{large?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button></header>
 {error?<p>Không tải được biểu đồ. Hãy mở Chi tiết.</p>:<div ref={ref} style={{height:large?460:260}}/>}
 {pick!==undefined&&<p role="status">{item.labels[pick]} · {item.values[pick]} <button type="button" onClick={()=>detail(item.id)}>Mở bảng chi tiết →</button></p>}</article>
}
