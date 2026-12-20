'use client'
import {editions} from './Operations'
import {previousPeriod} from '../lib/team-script'
import {useEffect,useRef,useState} from 'react'
import {DndContext,closestCenter,KeyboardSensor,PointerSensor,useSensor,useSensors} from '@dnd-kit/core'
import {SortableContext,sortableKeyboardCoordinates,rectSortingStrategy} from '@dnd-kit/sortable'
import SortCard from './SortCard'
import type {SlidePlan} from '../lib/studio-slides'
import {chartSlides,chartTitle,metric,rollup} from '../lib/studio-slides'
import {useWorkFeed} from './WorkBoard'
type Row=Record<string,unknown>
type Data={rows:Row[],fields:string[],labels:string[]}
type Card={omit?:boolean;source:string;by:number;kind:string;color:string;wide:boolean;height:number;measure:number}
const names:Record<string,string>={overview:'Tổng hợp',staff:'Nhân sự',tasks:'Công việc',done:'Hoàn thành',late:'Quá hạn',plans:'Kế hoạch',checks:'Giám sát',violations:'Vi phạm',issues:'Tồn tại',kpi:'KPI nhân sự'}
const kinds=['Cột','Đường','Tròn','Donut','Radar','Heatmap','Gauge','Kết hợp','Thanh ngang','Vùng','Phễu','Treemap','Phân tán','Cột chồng','Chồng 100%']
const initial:Card={source:'overview',by:0,measure:1,kind:'Cột',color:'#1762ce',wide:false,height:290}
function groupName(r:Row,f:string){
 const name=String(r[f]??'')||'Chưa ghi'
 return f==='name'&&r.staffId?name+' · '+r.staffId:name
}
function group(rows:Row[],field:string,value:string){
 const groups=new Map<string,number>(),counts=new Map<string,number>()
 for(const row of rows){
  const k=groupName(row,field)
  if(value==='total'&&(row[value]==null||row[value]===''))continue
  const n=value?Number(row[value]):1
  if(Number.isFinite(n)){groups.set(k,(groups.get(k)||0)+n);counts.set(k,(counts.get(k)||0)+1)}
 }
 if(value==='total')for(const [k,v] of groups)groups.set(k,Math.round(100*v/counts.get(k)!)/100)
 return groups
}
function Chart({config,data,previous,preview}:{config:Card;data:Data;previous?:Row[];preview:boolean}){
 const ref=useRef<HTMLDivElement>(null)
 const [detail,pick]=useState('')
 const {by,kind,color,measure}=config
 const field=data.fields[by],value=measure?data.fields[measure]:''
 const current=group(data.rows,field,value),last=group(previous||[],field,value)
 const keys=[...new Set([...current.keys(),...last.keys()])]
 const [offset,jump]=useState(0)
 const start=offset<keys.length?offset:0
 const labels=keys.slice(start,start+12),values=labels.map(k=>current.get(k)??NaN),old=labels.map(k=>last.get(k)??NaN)
 const max=Math.max(1,...values.filter(Number.isFinite),...old.filter(Number.isFinite))
 const palette=[color,'#14a5a0','#e19025','#7050bb','#df6271','#163e69']
 const pie=['Tròn','Donut'].includes(kind)
 const series=(type:string,points:number[],name:string)=>({name,type,data:points,smooth:true})
 const compare=!!previous&&['Cột','Đường','Kết hợp'].includes(kind)
 const options={color:palette,tooltip:{renderMode:'richText'},grid:{bottom:65,left:52,right:30,top:36},
 ...(['Phễu','Treemap'].includes(kind)?{series:[{type:kind==='Phễu'?'funnel':'treemap',roam:false,nodeClick:false,breadcrumb:{show:false},data:labels.map((name,i)=>({name,value:values[i]}))}]}:
 kind==='Thanh ngang'?{grid:{left:100,right:22,top:32,bottom:28},xAxis:{type:'value'},yAxis:{type:'category',data:labels,axisLabel:{width:84,overflow:'truncate'}},series:[series('bar',values,'Kỳ này'),...(previous?[series('bar',old,'Kỳ trước')]:[])]}:
 ['Vùng','Phân tán','Cột chồng','Chồng 100%'].includes(kind)?{legend:{show:true},xAxis:{type:'category',data:labels,axisLabel:{rotate:25,width:80,overflow:'truncate'}},yAxis:{type:'value',max:kind==='Chồng 100%'?100:undefined},series:(previous?[values,old]:[values]).map((points,j)=>({...series(kind==='Vùng'?'line':kind==='Phân tán'?'scatter':'bar',kind==='Chồng 100%'?points.map((v,i)=>values[i]+old[i]>0?100*v/(values[i]+old[i]):NaN):points,j?'Kỳ trước':'Kỳ này'),stack:kind.includes('chồng')||kind==='Chồng 100%'?'period':undefined,areaStyle:kind==='Vùng'?{}:undefined}))}:
 pie?{series:[{type:'pie',radius:kind==='Tròn'?'60%':['37%','63%'],label:{width:85,overflow:'truncate'},data:labels.map((name,i)=>({name,value:values[i]}))}]}:
 kind==='Gauge'?{series:[{type:'gauge',radius:'76%',max,axisLine:{lineStyle:{color:[[1,color]]}},detail:{fontSize:18},data:[{value:values[0],name:labels[0]}]}]}:
 kind==='Radar'?{radar:{radius:'58%',indicator:labels.map(name=>({name,max}))},series:[{type:'radar',data:[{name:'Kỳ này',value:values}]}]}:
 kind==='Heatmap'?{xAxis:{type:'category',data:labels,axisLabel:{rotate:25}},yAxis:{type:'category',data:['Kỳ này']},visualMap:{show:false,min:0,max,inRange:{color:['#e2eefb',color]}},series:[{type:'heatmap',label:{show:true},data:values.map((v,i)=>[i,0,v])}]}:
 {legend:{show:compare||kind==='Kết hợp'},xAxis:{type:'category',data:labels,axisLabel:{rotate:25,width:85,overflow:'truncate'}},yAxis:{type:'value'},series:[series(kind==='Đường'?'line':'bar',values,'Kỳ này'),...(compare?[series(kind==='Cột'?'bar':'line',old,'Kỳ trước')]:kind==='Kết hợp'?[series('line',values.map(()=>[...current.values()].reduce((a,b)=>a+b,0)/current.size),'Trung bình các nhóm')]:[])]})}
 const json=JSON.stringify(options)
 useEffect(()=>{
  const el=ref.current
  if(!el)return
  let stop=false,cleanup=()=>{}
  void import('echarts').then(lib=>{
   if(stop)return
   const chart=lib.init(el,undefined,{renderer:'svg'})
   chart.setOption(JSON.parse(json))
   chart.on('click',p=>pick(kind==='Heatmap'?labels[p.dataIndex]:kind==='Gauge'?labels[0]:kind==='Radar'?'*':String(p.name||'')))
   const observer=new ResizeObserver(()=>chart.resize())
   observer.observe(el)
   cleanup=()=>{observer.disconnect();chart.dispose()}
  })
  return ()=>{stop=true;cleanup()}
 },[json])
 return <><h3>{names[config.source]} · {metric(config,data.labels)} theo {data.labels[by]}</h3>
 {['Cột chồng','Chồng 100%'].includes(kind)&&!previous?<p>Chọn So kỳ liền trước để chồng số liệu hai kỳ.</p>:!keys.length?<p>Không có dữ liệu trong kỳ.</p>:kind==='Radar'&&labels.length<3?<p>Radar cần từ 3 nhóm.</p>:<div ref={ref} style={{height:config.height}}/>}
 {kind==='Gauge'&&<small>Nhóm đầu tiên · thang đo theo giá trị lớn nhất.</small>}
 {keys.length>12&&<div><button disabled={!start} onClick={()=>jump(start-12)}>Trước</button> {start+1}–{start+labels.length} / {keys.length} nhóm <button disabled={start+12>=keys.length} onClick={()=>jump(start+12)}>Sau</button></div>}
 <details open={preview||!!detail}><summary>Số liệu và chi tiết</summary>
 {keys.map(k=><button key={k} onClick={()=>pick(k===detail?'':k)}>{k} · {current.get(k)??'—'}{previous?' / '+(last.get(k)??'—'):''}</button>)}
 {detail&&previous&&<><b>Kỳ trước</b>{previous.filter(r=>detail==='*'||groupName(r,field)===detail).map((row,i)=><p key={i}>{data.fields.map(k=>String(row[k]??'')).join(' · ')}</p>)}<b>Kỳ này</b></>}
 {detail&&data.rows.filter(r=>detail==='*'||groupName(r,field)===detail).map((row,i)=><p key={i}>{data.fields.map(k=>String(row[k]??'')).join(' · ')}</p>)}</details></>
}
export default function Studio({admin=false,packet,sources,period,canExport,scope,query,planRef,theme="ocean"}:{admin?:boolean;packet?:import("../lib/team-script").Packet;theme?:import("../lib/slide-design").ThemeKey;planRef?:React.MutableRefObject<SlidePlan|null>;sources:Record<string,Data>;period:string;canExport:boolean;scope:string;query:string}){
 const {who}=useWorkFeed()
 const key='ksnk.report.v1.'+(who||'sample')
 const [cards,set]=useState<Card[]>([initial,{...initial,source:'tasks',by:3,measure:0,kind:'Donut'}])
 const [open,show]=useState(false),[preview,view]=useState(false),[notice,say]=useState(''),[prior,compare]=useState<Record<string,Row[]>>(),[busy,lock]=useState(false)
 const [priorPeriod,setPeriod]=useState('')
 const [notes,note]=useState(''),[template,title]=useState('Mặc định'),[templates,listTemplates]=useState<string[]>([])
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem(key+'.list')||'[]');if(Array.isArray(saved))listTemplates(saved.filter(x=>typeof x==='string'))}catch{}},[key])
 const templateKey=template.trim()==='Mặc định'?key:key+'.layout.'+template.trim()
 const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}))
 const [cloud,sync]=useState<{name:string;id:string;kind:string;created_at:string}[]>([])
 const [cloudPage,at]=useState(0)
 async function layouts(offset=0){const list=await editions('?kind=layout&offset='+offset);sync(list);at(offset);say(list.length?'Chọn mẫu đã lưu bên dưới.':'Không có mẫu trên trang này.')}
 async function saveCloud(shared=false){
  await editions('',{kind:shared?'shared':'layout',payload:cards,name:template})
  await layouts();say('Đã lưu phiên bản mẫu trên hệ thống.')
 }
 async function useCloud(id:string){
  const d=await editions('?id='+id),list=d.payload
  if(d.kind==='report'||!Array.isArray(list)||!list.length||list.length>8||!list.every(c=>c&&Object.hasOwn(sources,c.source)&&kinds.includes(c.kind)&&Number.isInteger(c.by)&&sources[c.source].fields[c.by]&&Number.isInteger(c.measure)&&sources[c.source].fields[c.measure]&&/^#[0-9a-f]{6}$/i.test(c.color)&&c.height>=240&&c.height<=600))throw Error('Bố cục không phù hợp nguồn hiện tại.')
  title(d.name);set(list)
 }
 const [selected,select]=useState('')
 const presets:[string,string,number,number,string][]=[
 ['Nhân sự','staff',1,0,'Cột'],['Tổng hợp','overview',0,1,'Cột'],['Công việc','tasks',3,0,'Donut'],['Nhân viên','tasks',1,0,'Cột'],['Theo tổ','overview',0,2,'Cột'],['KPI','kpi',0,2,'Cột'],['Giám sát','checks',1,0,'Cột'],['Kế hoạch','plans',0,0,'Tròn'],['Vi phạm','violations',1,0,'Cột'],['Tồn tại','issues',2,0,'Cột']]
 function addPreset(label:string,source:string,by:number,measure:number,kind:string){
  show(true);view(false)
  const item={...initial,source,by,measure,kind,color:['#155bc5','#0d897b','#7653bc','#bb600d'][cards.length%4]}
  const existing=cards.findIndex(c=>c.source===source&&c.by===by&&c.measure===measure)
  if(existing>=0)set([{...cards[existing],omit:false},...cards.filter((_,j)=>j!==existing)])
  else if(cards.length<8)set([item,...cards])
  else{say('Mỗi mẫu có tối đa 8 biểu đồ. Hãy gỡ một biểu đồ để thêm.');return}
  select(label);say('Đã đưa chỉ số lên đầu báo cáo.')
 }
 const update=(i:number,patch:Partial<Card>)=>set(cards.map((c,j)=>i===j?{...c,...patch}:c))
 const move=(i:number,j:number)=>{const copy=cards.slice();copy.splice(j,0,...copy.splice(i,1));set(copy)}
 async function before(){
  if(!who){compare(Object.fromEntries(Object.entries(sources).map(([id,s])=>[id,s.rows.slice(0,-1)])));setPeriod('Kỳ mẫu trước');return}
  const q=new URLSearchParams(query),to=Date.parse(q.get('to')||''),from=Date.parse(q.get('from')||'')
  if(!(to>=from))throw Error('Chọn khoảng ngày để so sánh.')
  const prev=previousPeriod(q.get('from')!,q.get('to')!);q.set('from',prev.from);q.set('to',prev.to)
  const res=await fetch('/api/modules?'+q,{cache:'no-store'}),v=await res.json()
  if(!res.ok||!v.ok||canExport&&!v.canExport)throw Error('Không lấy được kỳ đối chiếu với quyền hiện tại.')
  compare({...v,overview:v.rows,staff:v.kpiReport?.rows,kpi:v.kpiReport?.rows,done:v.tasks?.filter((r:Row)=>r.reportDone),late:v.tasks?.filter((r:Row)=>r.reportOverdue)})
  setPeriod(q.get('from')+' – '+q.get('to'))
 }
 async function run(fn:()=>Promise<void>){lock(true);say('');try{await fn()}catch(e){say(String(e))}finally{lock(false)}}
  const seen=new Set<string>()
  const entries=cards.flatMap((c,i)=>{
   const fingerprint=[c.source,c.by,c.measure,c.kind].join('|')
   if(c.omit||seen.has(fingerprint))return []
   seen.add(fingerprint)
   const d=sources[c.source],field=d.fields[c.by],value=c.measure?d.fields[c.measure]:''
   const now=group(d.rows,field,value),past=group(prior?.[c.source]||[],field,value)
   const title=chartTitle(c,d.labels,names[c.source])
   const keys=[...new Set([...now.keys(),...past.keys()])]
   return keys.length?[{title,c,keys,now,past,i,total:rollup(c,d.rows,now),previous:rollup(c,prior?.[c.source]||[],past)}]:[]
  })
 const plan:SlidePlan={entries,notes,comparison:prior?priorPeriod:'',active:open}
 useEffect(()=>{if(planRef){planRef.current=plan;return ()=>{planRef.current=null}}})
 async function slides(){
  if(!canExport)return
  const [{default:Pptx},{design,coverSlide,sectionSlide}]=await Promise.all([import('pptxgenjs'),import('../lib/slide-design')])
  const deck=new Pptx()
  design(deck,theme)
  let page=1
  coverSlide(deck,scope,period,'Báo cáo chuyên đề KSNK')
  const section=(name:string)=>sectionSlide(deck,name,scope,period,++page)
  if(!entries.some(x=>x.keys.length))throw Error('Không có số liệu để xuất.')
  const contents=section('Nội dung báo cáo')
  entries.forEach((x,i)=>contents.addText(String(i+1).padStart(2,'0')+'    '+x.title,{x:.9,y:2.2+.55*i,w:11.5,h:.46,fontSize:16,bold:true,color:i%2?'12487A':'165DAB',fit:'shrink'}))
  const overview=section('Tổng quan chỉ số')
  entries.forEach(({title,total,previous,now,past},i)=>{
   overview.addText(title,{x:.8,y:2.22+.55*i,w:8.4,h:.46,fontSize:15,color:'143D70',fit:'shrink'})
   overview.addText((now.size?total.toLocaleString('vi-VN'):'—')+(prior?'   /   '+(past.size?previous.toLocaleString('vi-VN'):'—'):''),{x:9.4,y:2.22+.55*i,w:3,h:.46,bold:true,fontSize:18,color:'1664BE',align:'right'})
  })
  if(prior)overview.addText('Kỳ này / kỳ trước · '+priorPeriod,{x:.8,y:6.65,w:11,h:.28,fontSize:11,color:'546A87'})
  if(packet)(await import('../lib/team-export')).teamSlides(deck,packet,period,()=>++page)
  chartSlides(deck,plan,scope,period,()=>++page)
  const end=section('Kết luận & phân tích · Hướng khắc phục')
  end.addText(notes.trim()||'Tổng hợp '+entries.length+' chỉ số trong phạm vi '+scope+'. Đối chiếu các nhóm có chênh lệch và thống nhất người phụ trách, thời hạn xử lý.',{x:.9,y:2.45,w:11.5,h:3.7,fill:{color:'F1F6FF'},margin:.3,align:'left',valign:'top',fontSize:19,color:'123E6E',fit:'shrink'})
  await deck.writeFile({fileName:'Bao-cao-chuyen-de-KSNK.pptx'})
 }
 async function save(type:string){
  if(!canExport)return
  const rows=entries.flatMap(({c})=>{
   const d=sources[c.source],f=d.fields[c.by],m=c.measure?d.fields[c.measure]:''
   const now=group(d.rows,f,m),past=group(prior?.[c.source]||[],f,m)
   return [...new Set([...now.keys(),...past.keys()])].map(k=>[names[c.source],d.labels[c.by],k,metric(c,d.labels),now.get(k)??'—',...(prior?[past.get(k)??'—',now.has(k)&&past.has(k)?Number((now.get(k)!-past.get(k)!).toFixed(2)):'—']:[])])
  })
  const lines=[['KSNK Ngoại khoa 115',scope,period],['Nguồn','Phân theo','Nhóm','Chỉ số','Kỳ này',...(prior?[priorPeriod,'Chênh lệch']:[])],...rows]
  let blob:Blob
  if(type==='xlsx'){
   const {Workbook}=await import('exceljs'),book=new Workbook(),page=book.addWorksheet('KSNK')
   packet?.blocks.forEach((b,i)=>{const t=book.addWorksheet('Tổ '+(i+1));t.addRows([[b.title,scope,period],b.columns,...b.rows,['Kết luận',b.analysis],['Hướng khắc phục',b.action]]);t.getRow(2).font={bold:true};t.columns.forEach(c=>c.width=32)})
   page.addRows(lines);page.views=[{state:'frozen',ySplit:2}];page.autoFilter=prior?'A2:G2':'A2:E2';page.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};page.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF103663'}};page.columns.forEach(c=>c.width=30);page.getRow(2).font={bold:true,color:{argb:'FF13478A'}}
   blob=new Blob([await book.xlsx.writeBuffer()])
  }else{
   const {Document,Paragraph,Packer,Table,TableCell,TableRow,WidthType,TextRun}=await import('docx')
   blob=await Packer.toBlob(new Document({sections:[{children:[new Paragraph({heading:'Heading1',text:'Báo cáo chuyên đề KSNK'}),new Paragraph(lines[0].join(' · ')),new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:lines.slice(1).map((r,i)=>new TableRow({tableHeader:i===0,children:r.map(v=>new TableCell({shading:{fill:i===0?'143F78':i%2?'FFFFFF':'EBF4FC'},children:[new Paragraph({children:[new TextRun({text:String(v),size:20,color:i===0?'FFFFFF':'173B65',bold:i===0})]})]}))}))}),...(packet?.blocks||[]).flatMap(b=>[new Paragraph({heading:'Heading2',text:b.title}),...[b.columns,...b.rows].map(r=>new Paragraph(r.join(' · '))),new Paragraph('Kết luận · '+b.analysis),new Paragraph('Hướng khắc phục · '+b.action)]),new Paragraph(notes)]}]}))
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Bao-cao-KSNK.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 return <section className={'panel-card nk-studio'+(preview?' preview':'')}>
 <div className="studio-head"><small>KSNK 115 · PHÂN TÍCH</small><h2>Thiết kế báo cáo</h2><p>Chọn chủ đề để đưa chỉ số lên đầu bố cục. Lưu mẫu trên thiết bị hoặc tài khoản.</p></div>
 <div className="studio-picks">{presets.map(([label,source,by,measure,kind])=>sources[source]?.fields[by]&&<button key={label} aria-pressed={selected===label} onClick={()=>addPreset(label,source,by,measure,kind)}>{label}</button>)}</div>
 <button onClick={()=>show(!open)} aria-expanded={open}>Báo cáo tùy chỉnh · {open?'Thu gọn':'Mở trình thiết kế'}</button>
 {open&&<><h2>{scope} · {period}</h2>
 <div className="nk-tools">
 <button disabled={busy} onClick={()=>run(()=>saveCloud())}>Lưu mẫu cá nhân</button>
 {admin&&<button disabled={busy} onClick={()=>run(()=>saveCloud(true))}>Lưu mẫu dùng chung</button>}
 <button disabled={busy} onClick={()=>run(()=>layouts())}>Mẫu trên hệ thống</button>
 {cloud.map(c=><button key={c.id} disabled={busy} onClick={()=>run(()=>useCloud(c.id))}>{c.kind==='shared'?'Chung':'Cá nhân'} · {c.name} · {new Date(c.created_at).toLocaleString('vi-VN')}</button>)}
 {cloudPage>0&&<button onClick={()=>run(()=>layouts(cloudPage-20))}>Trang trước</button>}{cloud.length===20&&<button onClick={()=>run(()=>layouts(cloudPage+20))}>Trang sau</button>}
 <input aria-label="Tên mẫu" list="report-templates" value={template} maxLength={60} onChange={e=>title(e.target.value)}/><datalist id="report-templates">{templates.map(x=><option key={x}>{x}</option>)}</datalist>
 <button disabled={cards.length>=8} onClick={()=>{const next=presets.find(([,source,by,measure])=>sources[source]&&!cards.some(c=>c.source===source&&c.by===by&&c.measure===measure));if(next){const [,source,by,measure,kind]=next;set([...cards,{...initial,source,by,measure,kind}])}else set([...cards,initial])}}>+ Biểu đồ</button>
 <button onClick={()=>run(async()=>{if(!template.trim())throw Error('Nhập tên mẫu.');const items=Array.from(new Set([...templates,template.trim()]));localStorage.setItem(templateKey,JSON.stringify(cards));localStorage.setItem(key+'.list',JSON.stringify(items));listTemplates(items);say('Đã lưu bố cục trên thiết bị này.')})}>Lưu mẫu</button>
 <button onClick={()=>run(async()=>{const list:Card[]=JSON.parse(localStorage.getItem(templateKey)||'[]');if(!Array.isArray(list)||!list.length||list.length>8||!list.every(c=>Object.hasOwn(sources,c.source)&&kinds.includes(c.kind)&&sources[c.source].fields[c.by]&&/^#[0-9a-f]{6}$/i.test(c.color)))throw Error('Chưa có mẫu hợp lệ.');set(list)})}>Dùng mẫu</button>
 <button disabled={busy} onClick={()=>prior?(compare(undefined),setPeriod('')):run(before)}>{prior?'Bỏ đối chiếu':'So kỳ liền trước'}</button>
 {canExport&&<button className="ks-ppt" disabled={busy||!entries.length} onClick={()=>run(slides)}>PowerPoint · {entries.length} biểu đồ</button>}
 <button onClick={()=>view(!preview)}>{preview?'Chỉnh sửa':'Xem trước'}</button>
 {canExport&&preview&&<><button onClick={()=>window.print()}>In / PDF</button><button disabled={busy} onClick={()=>run(slides)}>PowerPoint tùy chỉnh</button>{['xlsx','docx'].map(t=><button key={t} disabled={busy} onClick={()=>run(()=>save(t))}>{t==='xlsx'?'Excel':'Word'}</button>)}</>}
 </div>
 <div className="ks-plan"><strong>Bố cục PowerPoint · {entries.length} biểu đồ</strong>
 <p>Bìa → Mục lục → Tổng quan → Biểu đồ và hướng khắc phục → Kết luận</p>
 {packet&&<p>Gồm {packet.blocks.length} bảng riêng của tổ và phân tích.</p>}<ol>{entries.map(e=><li key={e.i}>{e.title} · {Math.ceil(e.keys.length/8)} slide</li>)}</ol>
 {cards.length>entries.length&&<p>Đã bỏ {cards.length-entries.length} thẻ không chọn, trùng cấu hình hoặc không có dữ liệu. Thẻ trùng giữ màu của thẻ đầu.</p>}
 <small>Tối đa 8 nhóm mỗi slide. Heatmap, gauge, vùng, phễu, treemap, phân tán và chồng chuyển thành thanh ngang trong PowerPoint. Điểm KPI được tính bình quân khi gộp nhóm.</small></div>
 <label>Nhận xét và kết luận<textarea rows={2} maxLength={900} value={notes} onChange={e=>note(e.target.value)} placeholder="Nội dung kết luận đưa vào PowerPoint và Word"/></label>
 {preview&&<p>PowerPoint dùng biểu đồ chỉnh sửa được. Heatmap, gauge và nhóm tròn quá 8 mục chuyển sang thanh ngang.</p>}{prior&&<p>Kỳ này / kỳ trước ({priorPeriod}) · Tháng trọn kỳ được so theo lịch.</p>}<p role="status">{busy?'Đang xử lý…':notice}</p>
 <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({active,over})=>{if(over&&active.id!==over.id)move(Number(active.id),Number(over.id))}}>
 <SortableContext items={cards.map((_,i)=>String(i))} strategy={rectSortingStrategy}>
 <div className="nk-grid">{cards.map((c,i)=>{
 const d=sources[c.source]
 return <SortCard key={i} index={i} wide={c.wide} preview={preview}>
 {!preview&&<label className="ks-include"><input type="checkbox" checked={!c.omit} onChange={e=>update(i,{omit:!e.target.checked})}/> Đưa vào PowerPoint</label>}
 {!preview&&<div className="studio-fields"><button onClick={()=>move(i,i?i-1:cards.length-1)}>↑ Đổi vị trí</button>
 <select aria-label="Nguồn" value={c.source} onChange={e=>update(i,{source:e.target.value,by:0,measure:0})}>{Object.keys(sources).map(k=><option key={k} value={k}>{names[k]}</option>)}</select>
 <select aria-label="Phân nhóm" value={c.by} onChange={e=>update(i,{by:+e.target.value})}>{d.labels.map((l,j)=><option key={l} value={j}>{l}</option>)}</select>
 <select aria-label="Chỉ số" value={c.measure} onChange={e=>update(i,{measure:+e.target.value})}><option value={0}>Số lượt</option>{d.labels.map((l,j)=>(c.source==='overview'&&j>0||c.source==='kpi'&&j===2||c.source==='checks'&&j>=4)&&<option key={l} value={j}>{c.source==='kpi'?'Điểm KPI bình quân':l}</option>)}</select>
 <select aria-label="Biểu đồ" value={c.kind} onChange={e=>update(i,{kind:e.target.value})}>{kinds.map(k=><option key={k}>{k}</option>)}</select>
 <input aria-label="Màu" type="color" value={c.color} onChange={e=>update(i,{color:e.target.value})}/>
 <input aria-label="Chiều cao" type="range" min="240" max="600" value={c.height} onChange={e=>update(i,{height:+e.target.value})}/>
 <button onClick={()=>update(i,{wide:!c.wide})}>{c.wide?'Nửa trang':'Cả hàng'}</button>
 <button disabled={cards.length>=8} onClick={()=>set([...cards,{...c}])}>Nhân đôi</button>
 <button disabled={cards.length===1} onClick={()=>set(cards.filter((_,j)=>i!==j))}>Gỡ</button></div>}
 <Chart key={c.source+c.by+c.kind+i} config={c} data={d} previous={prior?.[c.source]} preview={preview}/>
 </SortCard>})}</div></SortableContext></DndContext></>}</section>
}
