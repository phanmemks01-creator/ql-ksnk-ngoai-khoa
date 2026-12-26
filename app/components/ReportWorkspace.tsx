'use client'
import {useState, type ReactNode} from 'react'
import dynamic from 'next/dynamic'
import {CalendarDays, CheckCheck, CircleAlert, ClipboardCheck, Layers3, ListChecks, ListFilter, RotateCcw, Siren, TriangleAlert, X, ArrowUp} from 'lucide-react'
import {motion, useReducedMotion} from 'framer-motion'
import {Button} from './ui/button'
import {Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger} from './ui/dialog'
import {briefingMetrics, type ProgressRow} from '../../lib/briefing-progress'

const Charts=dynamic(()=>import('./ReportCharts'),{ssr:false,loading:()=><div className="chart-placeholder" role="status">Đang vẽ biểu đồ…</div>})
type Section={id:string;label:string}
type Params={from:string;to:string;department:string;person:string;reportSection:string[]}
type FilterProps={
 mode?:string;switchMode?:(v:string)=>void;
 current:Params; fixedDepartment?:string; fixedPerson?:string; selectedDepartment?:string
 departments:string[]; busy:boolean; apply:(next:Params)=>void; defaults:string[]
 sectionPicker:(ids:string[],change:(v:string[])=>void)=>ReactNode
 personPicker:(value:string,department:string,change:(v:string)=>void)=>ReactNode
}
export const displayPeriod=(s:string)=>s.replace(/(\d{4})-(\d\d)-(\d\d)/g,'$3/$2/$1')
const presets=['Tuần này','Tuần trước','Tháng này','Tháng trước','Hôm nay','Quý này','Năm nay','Hôm qua','6 tháng đầu năm','6 tháng cuối năm','Đầu tháng đến nay','Quý trước','Năm trước']
function range(index:number){
 const now=new Date(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date())+'T00:00:00')
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date())
 if(index===11||index===12){
  const year=Number(day.slice(0,4)),month=index===11?Math.floor((Number(day.slice(5,7))-1)/3)*3:0
  const date=(m:number,d:number)=>new Date(Date.UTC(year,m,d)).toISOString().slice(0,10)
  return {from:date(month-(index===11?3:12),1),to:date(month,0)}
 }
 if(index===10)return {from:day.slice(0,8)+'01',to:day}
 if(index===7){const y=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);return {from:y,to:y}}
 if(index===8||index===9)return {from:day.slice(0,4)+(index===8?'-01-01':'-07-01'),to:day.slice(0,4)+(index===8?'-06-30':'-12-31')}
 const start=new Date(now.getFullYear(),now.getMonth(),now.getDate())
 if(index===4){}else if(index>=5)start.setMonth(index===5?Math.floor(now.getMonth()/3)*3:0,1);else if(index<2)start.setDate(start.getDate()-(start.getDay()+6)%7-index*7)
 else start.setMonth(start.getMonth()-(index-2),1)
 const end=new Date(start)
 if(index===4){}else if(index>=5)end.setMonth(start.getMonth()+(index===5?3:12),0);else if(index<2)end.setDate(end.getDate()+6)
 else end.setMonth(end.getMonth()+1,0)
 const iso=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 return {from:iso(start),to:iso(end)}
}
export function ReportFilters({mode='all',switchMode,current,fixedDepartment,fixedPerson,selectedDepartment,departments,busy,apply,defaults,sectionPicker,personPicker}:FilterProps){
 const [fold,setFold]=useState(false)
 const [draft,setDraft]=useState<Params|null>(null)
 const active={...current,department:fixedDepartment||current.department||selectedDepartment||'',person:fixedPerson||current.person||''}
 const next=draft||active
 const update=(v:Partial<Params>)=>setDraft({...next,...v})
 const invalid=!next.from||!next.to?'Chọn đủ ngày bắt đầu và kết thúc.':next.from>next.to?'Ngày kết thúc phải từ ngày bắt đầu trở đi.':!next.reportSection.length?'Chọn ít nhất một nội dung báo cáo.':''
 const submit=(params:Params)=>{setDraft(null);apply(params)}
 const checks=active.reportSection.length===2&&active.reportSection.includes('matrix')&&active.reportSection.includes('checklists')
 const choices=[...new Set([...departments,active.department].filter(Boolean))]
 const blocked=busy||!next.from||!next.to||next.from>next.to
 const pick=(department:string)=>{switchMode?.(department?'team':'all');submit({...next,department,person:fixedPerson||'',reportSection:defaults})}
 const navigate=(v:string,list:string[])=>{switchMode?.(v);if(draft||list.join()!==active.reportSection.join())submit({...next,reportSection:list})}
 const count=new Set(next.reportSection.map(id=>id.split(':')[0])).size
 return <form data-fold={fold} className="report-filter" onSubmit={e=>{e.preventDefault();if(!invalid&&!busy)submit(next)}}>
  <div style={{display:'flex',flexWrap:'wrap',gap:9,alignItems:'center',gridColumn:'1/-1',paddingBottom:9}} role="group" aria-label="Loại báo cáo giao ban">
   <Button type="button" variant={mode==='overview'?'default':'outline'} disabled={blocked} onClick={()=>navigate('overview',defaults)}>Tổng quan điều hành</Button>
   {!fixedDepartment&&!selectedDepartment&&<Button type="button" variant={mode==='all'&&!active.department&&!checks?'default':'outline'} disabled={blocked} onClick={()=>pick('')}>Báo cáo toàn khoa</Button>}
   <Button type="button" variant={mode==='team'&&active.department&&!checks?'default':'outline'} disabled={blocked||!choices.length} onClick={()=>pick(fixedDepartment||next.department||choices[0])}>Báo cáo tổ</Button>
   {mode==='team'&&<select aria-label="Chọn tổ giao ban" style={{maxWidth:'100%',minHeight:36}} disabled={blocked||!!fixedDepartment} value={active.department} onChange={e=>pick(e.target.value)}>
    <option disabled value="">Chọn tổ giao ban</option>{choices.map(d=><option key={d} value={d}>{d}</option>)}
   </select>}
   <Button type="button" variant={checks?'default':'outline'} disabled={blocked} onClick={()=>navigate('checks',['checklists','matrix'])}>Phân tích bảng kiểm giám sát</Button>
   {([['staff','Nhân sự và KPI',['kpi','tasks']],['improve','Tồn tại và cải tiến',['issues','incidents','next-week']],['design','Thiết kế tùy chỉnh',defaults]] as [string,string,string[]][]).map(([v,label,list])=><Button key={v} variant={mode===v?'default':'outline'} disabled={blocked} type="button" onClick={()=>navigate(v,list)}>{label}</Button>)}
   <button type="button" className="bg-fold" aria-expanded={!fold} onClick={()=>setFold(!fold)}>{fold?'Mở bộ lọc':'Thu gọn bộ lọc'}</button>
  </div>
  <div className="r-period">
   <div className="preset-list" role="group" aria-label="Kỳ báo cáo">
    {presets.slice(0,5).map((name,i)=>{const dates=range(i);return <button type="button" key={name} aria-pressed={dates.from===next.from&&dates.to===next.to} onClick={()=>update(dates)}>{name}</button>})}
    <select aria-label="Kỳ khác" value={presets.findIndex((_,i)=>i>=5&&range(i).from===next.from&&range(i).to===next.to)} onChange={e=>update(range(Number(e.target.value)))}><option value={-1} disabled>Kỳ khác…</option>{presets.slice(5).map((name,i)=><option key={name} value={i+5}>{name}</option>)}</select>
   </div>
   <Dialog><DialogTrigger asChild><Button size="sm" variant="outline"><Layers3 size={16}/>Nội dung ({count}/12)</Button></DialogTrigger>
    <DialogContent className="section-dialog"><DialogTitle>Chọn nội dung báo cáo</DialogTitle>
     <DialogDescription>Nhóm công việc và kế hoạch kỳ tới cho phép chọn từng loại việc.</DialogDescription>
     {sectionPicker(next.reportSection,reportSection=>update({reportSection}))}
     <div className="flex justify-end mt-4"><DialogClose asChild><Button>Xong</Button></DialogClose></div>
    </DialogContent>
   </Dialog>
  </div>
  <div className="r-fields">
   <label>Từ ngày<input type="date" required value={next.from} onChange={e=>update({from:e.target.value})}/></label>
   <label>Đến ngày<input type="date" required value={next.to} onChange={e=>update({to:e.target.value})}/></label>
   <label>Bộ phận<select disabled={Boolean(fixedDepartment)} value={next.department} onChange={e=>update({department:e.target.value,person:fixedPerson||''})}>
    {!fixedDepartment&&!selectedDepartment&&<option value="">Tất cả bộ phận</option>}
    {[...new Set([...departments,next.department])].filter(Boolean).map(d=><option key={d}>{d}</option>)}
   </select></label>
   <label>Nhân viên{fixedPerson?<input value={fixedPerson} disabled/>:personPicker(next.person,next.department,person=>update({person}))}</label>
   <div className="flex items-center gap-2">
    <Button type="submit" disabled={Boolean(invalid)||busy}><ListFilter size={16}/>Áp dụng</Button>
    <Button variant="outline" size="icon" title="Đặt lại bộ lọc" aria-label="Đặt lại bộ lọc" disabled={busy}
     onClick={()=>submit({...range(10),department:fixedDepartment||selectedDepartment||'',person:fixedPerson||'',reportSection:defaults})}><RotateCcw size={16}/></Button>
   </div>
  </div>
  {invalid?<p role="alert">{invalid}</p>:draft?<p role="status">Bấm Áp dụng để cập nhật số liệu và tệp xuất theo bộ lọc mới.</p>:null}
 </form>
}

const icons=[ListChecks,CheckCheck,CircleAlert,CalendarDays,ClipboardCheck,Siren,TriangleAlert]
export function ReportOverview({hideMetrics=false,summary,progress,metric,choose,children,showProgress}:{
 hideMetrics?:boolean;summary:Record<string,number>;progress:ProgressRow[];metric:string;choose:(value:string)=>void;children:ReactNode;showProgress:boolean
}){
 const reduced=useReducedMotion()
 const metrics=briefingMetrics(summary)
 return <section id="briefing-board" aria-label="Kết quả trong kỳ">
  {!hideMetrics&&<div className="metric-list">
   {metrics.map((entry,i)=>{
    const Icon=icons[i]
    return <motion.button key={entry.key} type="button" data-metric={entry.key} aria-pressed={metric===entry.key}
     initial={false} whileHover={reduced?undefined:{y:-2}} whileTap={reduced?undefined:{scale:.99}}
     onClick={()=>choose(metric===entry.key?'':entry.key)}>
     <i><Icon size={18}/></i><span>{entry.label}</span><b>{entry.value}</b>
    </motion.button>
   })}
  </div>}
  {!hideMetrics&&metric&&<section className="panel-card detail-metric"><div className="flex items-center justify-between"><h3>{metrics.find(m=>m.key===metric)?.label}</h3><Button variant="ghost" size="icon" aria-label="Đóng danh sách" onClick={()=>choose('')}><X size={17}/></Button></div>{children}</section>}
  {showProgress&&<Charts progress={progress} total={summary.taskTotal||0} done={summary.taskDone||0}/>}
 </section>
}
const chapters=[
 ['Tổng quan điều hành',['overview']],['Kết quả công việc',['tasks']],
 ['Giám sát chuyên môn',['checklists','routine','sudden','matrix']],
 ['Nhân sự và KPI',['kpi']],['Sự cố và cải tiến',['incidents','issues']],
 ['Kế hoạch',['weekly','monthly','next-week']]
] as const
export function ReportIndex({sections}:{sections:Section[]}){
 return <div className="detail-nav" id="briefing-details">
  <h3>Chi tiết báo cáo</h3>
  <select value="" aria-label="Đi tới nội dung" onChange={e=>{
    const el=document.querySelector<HTMLElement>('[data-report-region="'+e.target.value+'"]')
    if(el){el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:'start'})}
  }}>
   <option value="" disabled>Đi tới nội dung ({sections.length})</option>
    {chapters.map(([name,ids])=>{
     const visible=sections.filter(s=>(ids as readonly string[]).includes(s.id))
     return visible.length?<optgroup key={name} label={name}>{visible.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</optgroup>:null
   })}
  </select>
  <Button size="icon" variant="ghost" aria-label="Về đầu báo cáo" title="Về đầu báo cáo" onClick={()=>window.scrollTo(0,0)}><ArrowUp size={18}/></Button>
 </div>
}
