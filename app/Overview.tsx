'use client'
import {useState,useEffect,useMemo,useRef} from 'react'
import {TodayOptions,useTodayOptions} from './Today115'
import './overview-dashboard.css'
import './operation115.css'
import dynamic from 'next/dynamic'
import {motion} from 'framer-motion'
import {Moon,Sun,CalendarDays,ArrowUpRight,ListChecks,ChartColumn,Clock3} from 'lucide-react'
import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query'
import {useReactTable,getCoreRowModel,getPaginationRowModel,getSortedRowModel,flexRender,type ColumnDef} from '@tanstack/react-table'
import {PieChart,Pie,Cell,ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip} from 'recharts'
import {DynamicPanel} from './DynamicReports'
import MonthlyBreakdown from './components/MonthlyBreakdown'
import {Button} from './components/ui/button'
import {useWorkFeed,type Item} from './WorkBoard'
import {isWorkEnded} from '../lib/work-warning-policy'
const Calendar=dynamic(()=>import('./WorkCalendar'),{ssr:false})
const iso=(d:Date)=>d.toISOString().slice(0,10)
const shift=(day:string,n:number)=>iso(new Date(Date.parse(day)+n*86400000))
const vnDay=()=>iso(new Date(Date.now()+25200000))
const fmt=(s:string)=>s?s.split('-').reverse().join('/'):'Chưa đặt hạn'
function date(s=''){
 if(!s)return ''
 const v=s.trim().replace(/^(\d\d)\/(\d\d)\/(\d{4}).*/,'$3-$2-$1').slice(0,10)
 return /^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))?v:''
}
const due=(x:Item)=>date(x.deadline)||date(x.due)
const high=(x:Item)=>/cao|khẩn|gấp|trọng điểm/i.test(x.priority||'')
const ended=(x:Item)=>isWorkEnded(x.status||'')
const phase=(x:Item)=>ended(x)?'Hoàn thành':/^(mới|chưa|chờ nhận)/i.test(x.status||'Mới')?'Chưa thực hiện':'Đang thực hiện'
const groups=['Tổng công việc','Hoàn thành','Đang thực hiện','Chưa thực hiện','Hôm nay','Sắp đến hạn','Quá hạn','Ưu tiên','Chờ phê duyệt']
const colors=['#2563eb','#16a34a','#ea580c','#64748b','#0d7984','#b85c07','#dc2626','#ab4209','#7c3aed']
type Nav=(key:'checklists'|'violations'|'plans'|'kpi'|'tasks'|'reminders')=>void
type Props={alerts?:Record<string,any>[];manager:boolean;onOpen:Nav;sample?:Item[]}
export default function Overview(props:Props){
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,staleTime:60000,refetchOnWindowFocus:false}}}))
 return <QueryClientProvider client={client}><Panel {...props}/></QueryClientProvider>
}
function Panel({manager,onOpen,sample,alerts}:Props){
 const feed=useWorkFeed(),who=sample?'demo':feed.who
 const [day,today]=useState(vnDay),[dark,theme]=useState(false)
 useEffect(()=>{
  theme(document.documentElement.dataset.mode==='dark'||localStorage.getItem('nk.mode')==='dark')
  const check=()=>today(vnDay()),timer=setInterval(check,60000)
  document.addEventListener('visibilitychange',check)
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check)}
 },[])
 useEffect(()=>{document.documentElement.dataset.mode=dark?'dark':'light'},[dark])
 const monday=shift(day,-((new Date(day).getUTCDay()+6)%7)),month=day.slice(0,7)+'-01'
 const endMonth=shift(shift(month,32).slice(0,7)+'-01',-1)
 const quarter=day.slice(0,5)+String(Math.floor((Number(day.slice(5,7))-1)/3)*3+1).padStart(2,'0')+'-01'
 const [reports,showReports]=useState(false),[monitorMonth,setMonth]=useState(''),[qualityOpen,expandQuality]=useState(false)
 const qMonth=monitorMonth||month.slice(0,7),qStart=qMonth+'-01',qEnd=qStart===month?day:shift(shift(qStart,32).slice(0,7)+'-01',-1)
 const [fold,collapse]=useState<string[]>([]),[profile,loaded]=useState('')
 const pref='overview115:'+who
 useEffect(()=>{try{const data=JSON.parse(localStorage.getItem(pref)||'[]');collapse(Array.isArray(data)?data:[])}catch{collapse([])}loaded(pref)},[pref])
 useEffect(()=>{if(profile===pref)localStorage.setItem(pref,JSON.stringify(fold))},[fold,pref,profile])
 const toggle=(k:string)=>collapse(v=>v.includes(k)?v.filter(x=>x!==k):[...v,k])

 const [period,range]=useState('Tháng này'),[dept,unit]=useState(''),[person,employee]=useState((manager||feed.team)?'':who),[status,filter]=useState(''),[bucket,pick]=useState('Tổng công việc'),[view,tab]=useState('Danh sách'),[extra,choose]=useState('Hôm nay'),[detail,inspect]=useState(''),[segment,segmentBy]=useState(''),[custom,dates]=useState([monday,shift(monday,6)])
 const [from,to]=period==='Hôm nay'?[day,day]:period==='Tuần này'?[monday,shift(monday,6)]:period==='Tháng này'?[month,endMonth]:period==='Năm nay'?[day.slice(0,4)+'-01-01',day.slice(0,4)+'-12-31']:period==='Quý này'?[quarter,shift(shift(quarter,95).slice(0,7)+'-01',-1)]:period==='Khoảng ngày'?custom:['','']
 const invalid=period==='Khoảng ngày'&&(!from||!to||from>to)
 const team=manager||feed.team,review=feed.review||!!sample
 const all=sample||feed.rows.map(r=>r.item)
 const assigned=(x:Item,id:string)=>x.performers?.includes(id)||(!x.performers?.length&&x.owner_id===id)
 const own=all.filter(x=>assigned(x,who))
 const reminders=own.filter(x=>x.kind==='reminder'&&!ended(x)&&!x.daily_done_today)
 const tasks=all.filter(x=>x.kind==='task'&&!/^hủy$/i.test(x.status))


 const context=tasks.filter(x=>(!dept||x.dept===dept)&&(!person||assigned(x,person)))
 const pool=context.filter(x=>!status||phase(x)===status)
 const scope=pool.filter(x=>!invalid&&(!from||due(x)>=from&&due(x)<=to))
 const late=(x:Item)=>!!due(x)&&due(x)<day&&!ended(x)
 const backlog=context.filter(late)
 const sets:Record<string,Item[]>={'Tổng công việc':scope,'Hôm nay':context.filter(x=>due(x)===day&&!ended(x)),'Sắp đến hạn':context.filter(x=>!ended(x)&&due(x)>day&&due(x)<=shift(day,3)),'Quá hạn':backlog,'Ưu tiên':context.filter(x=>high(x)&&!ended(x)),'Nhắc việc':reminders,'Chưa đặt hạn':context.filter(x=>!due(x)&&!ended(x)),'Mới giao':context.filter(x=>date(x.assigned)>=shift(day,-6)&&date(x.assigned)<=day)}
 const waitLabel=review?'Chờ phê duyệt':'Đang chờ duyệt'
 sets[waitLabel]=context.filter(x=>x.waiting&&!ended(x))
 const actions=['Quá hạn','Hôm nay',waitLabel,'Ưu tiên','Sắp đến hạn']
 const labels:Record<string,string>={'Hôm nay':'Đến hạn hôm nay','Sắp đến hạn':'Hạn trong 3 ngày tới','Ưu tiên':'Ưu tiên cao','Nhắc việc':'Nhắc việc của tôi','Mới giao':'Mới giao · 7 ngày'}

 const card=(k:string)=><button key={k} style={{'--accent':colors[groups.indexOf(k)]||colors[8]} as React.CSSProperties} aria-pressed={bucket===k} onClick={()=>{select(k);reveal()}}><span>{labels[k]||k}</span><b>{sets[k].length}</b><ArrowUpRight size={15}/></button>
 const myToday=context.filter(x=>!ended(x)&&(late(x)||due(x)===day||date(x.assigned)===day||(!!date(x.start||x.assigned)&&date(x.start||x.assigned)<=day&&due(x)>=day))).sort((a,b)=>Number(late(b))-Number(late(a))||Number(high(b))-Number(high(a))||due(a).localeCompare(due(b)))
 sets['Cần làm hôm nay']=myToday

 for(const k of groups.slice(1,4))sets[k]=scope.filter(x=>phase(x)===k)

 const chosen=sets[bucket]||[]
 const listing=useRef<HTMLDivElement>(null)
 const reveal=()=>requestAnimationFrame(()=>listing.current?.scrollIntoView({block:'start'}))
 const phases=groups.slice(1,4).map((name,i)=>({name,value:sets[name].length,color:colors[i+1]}))
 const [axis,chart]=useState('Ngày')
 const dimension=(x:Item)=>axis==='Tổ'?x.dept||'Chưa gắn tổ':due(x)||'Chưa đặt hạn'
 const metrics=new Map<string,{label:string;done:number;pending:number}>()
 for(const x of scope){const label=dimension(x),v=metrics.get(label)||{label,done:0,pending:0};v[ended(x)?'done':'pending']++;metrics.set(label,v)}
 const bars=[...metrics.values()].sort((a,b)=>a.label.localeCompare(b.label))
 const select=(key:string)=>{pick(key);segmentBy('');tab('Danh sách');inspect('')}
 const visible=useMemo(()=>chosen.filter(x=>!segment||dimension(x)===segment).sort((a,b)=>bucket==='Mới giao'?0:(due(a)||'9999').localeCompare(due(b)||'9999')),[chosen,segment,axis,bucket])
 const open=(id:string)=>sample?inspect(sample.find(x=>x.id===id)?.title||''):feed.open(id)
 const {options}=useTodayOptions()
 const daily=useQuery({queryKey:[who,'daily-checks',qStart,qEnd],enabled:!sample&&!!who&&(options.alerts||reports||team||extra==='Hôm nay'),queryFn:async({signal})=>{
  const res=await fetch('/api/modules?module=checklists&checklistMode=headers&from='+qStart+'&to='+qEnd,{signal,cache:'no-store'})
  const json=await res.json()
  if(!res.ok||json.canViewChecklistHistory===false||!Array.isArray(json.rows))throw Error('Chưa lấy được số phiếu trong quyền hiện tại.')
  return {staff:(json.staff||[]) as Record<string,string>[],rows:json.rows as Record<string,string>[],names:(json.departments||[]).filter((v:unknown)=>typeof v==='string') as string[]}
 }})

 const meetings=useQuery({queryKey:[who,'todayMeetings',day],enabled:!!who&&!sample&&options.meetings,refetchOnWindowFocus:true,queryFn:async({signal})=>{
  const res=await fetch('/api/resources',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'todayMeetings',who})})
  if(!res.ok)throw Error('Chưa tải được lịch họp')
  const rows=await res.json()
  if(!Array.isArray(rows))throw Error('Lịch họp không hợp lệ')
  return rows as {title:string;starts:string}[]
 }})
 const refreshDaily=daily.refetch,refreshMeetings=meetings.refetch
 useEffect(()=>{
  if(sample||!who)return
  let timer=0
  function sync(){
   if(document.hidden||timer)return
   timer=window.setTimeout(()=>{timer=0;if(document.hidden)return;if(options.meetings)void refreshMeetings();if(team&&qStart===month)void refreshDaily()},5000)
  }
  window.addEventListener('ksnk-live',sync);document.addEventListener('visibilitychange',sync)
  return()=>{clearTimeout(timer);window.removeEventListener('ksnk-live',sync);document.removeEventListener('visibilitychange',sync)}
 },[who,sample,team,options.meetings,refreshMeetings,refreshDaily,qStart,month])
 const codeId=new Map(Object.entries(feed.codes).filter(([,code])=>!!code).map(([id,code])=>[code,id]))
 const staff=(daily.data?.staff||[]).filter(s=>!/(nghỉ việc|ngừng hoạt động)/i.test(s.status||'')&&codeId.has(s.id))
 const units=[...new Set([...tasks.map(x=>x.dept||''),...staff.map(s=>s.department)].filter(Boolean))].sort()
 const roster=[...new Set([...tasks.filter(x=>!dept||x.dept===dept).flatMap(x=>x.performers||[]),...staff.filter(s=>!dept||s.department===dept).map(s=>codeId.get(s.id)!)])].filter(id=>id!==who)
 const matches=(x:Record<string,string>)=>(!dept||x.department===dept)&&(!person||(!!feed.codes[person]&&x.staffId===feed.codes[person]))
 const checks=(daily.data?.rows||[]).filter(r=>r.date>=qStart&&r.date<=qEnd&&matches(r))
 const todayChecks=qStart===month?daily.data?.rows.filter(x=>x.date===day&&(!dept||x.department===dept)):undefined
 const violations=useQuery({queryKey:[who,'unresolved',day],enabled:!sample&&!!who&&options.alerts,queryFn:async({signal})=>{
 const response=await fetch('/api/modules?module=violations&status='+encodeURIComponent('Chưa xử lý')+'&to='+day,{signal})
 if(!response.ok)throw Error('Không tải được vi phạm')
 const data=await response.json()
 if(!Array.isArray(data.rows))throw Error('Thiếu dữ liệu')
 return data.rows as Record<string,string>[]
 }})
 const unresolved=violations.data?.filter(x=>matches(x)&&x.status==='Chưa xử lý')
 const count=(rows:Record<string,string>[],key:string)=>rows.reduce((n,x)=>n+(Number(x[key])||0),0)
 const rate=(rows:Record<string,string>[])=>count(rows,'applied')?(100*count(rows,'pass')/count(rows,'applied')).toFixed(1)+'%':'—'
 const byPeople=!manager||!!dept
 const breakdown=byPeople?[...new Set([...roster,...context.some(x=>assigned(x,who))||staff.some(s=>codeId.get(s.id)===who&&(!dept||s.department===dept))?[who]:[]])]:units
 const details=breakdown.map(id=>{const test=(x:Item)=>byPeople?assigned(x,id):x.dept===id;const rows=scope.filter(test);return {id,name:byPeople?feed.names[id]||'Thành viên':id,total:rows.length,done:rows.filter(ended).length,late:backlog.filter(test).length,rows}})
 const go=(key:string)=>{select(key);reveal()}
 const reset=(id:string)=>{unit('');employee(id);filter('');select(groups[0])}



 const moduleKey=extra==='Giám sát'?'checklists':extra==='Vi phạm'?'violations':extra==='KPI'?'kpi':'plans'
 const query=useQuery({queryKey:[who,extra,day],enabled:!!extra&&!sample,queryFn:async({signal})=>{
  const week=extra==='Tuần',meeting=extra==='Lịch họp'
  const f=extra==='Hôm nay'?day:week?monday:month,t=extra==='Hôm nay'?day:week?shift(monday,6):endMonth
  const r=await fetch(meeting?'/api/resources':'/api/modules?module=' +moduleKey+'&from='+f+'&to='+t+(moduleKey==='checklists'?'&checklistMode=headers':moduleKey!=='plans'||extra==='Hôm nay'?'':'&type='+encodeURIComponent(week?'TUẦN':'THÁNG')),meeting?{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'upcoming',who})}:{signal,cache:'no-store'})
  if(!r.ok)throw Error('Không lấy được dữ liệu trong quyền hiện tại.')
  const d=await r.json()
  if(moduleKey==='checklists'&&d.canViewChecklistHistory===false)throw Error('Tài khoản chưa được cấp quyền xem lịch sử phiếu.')
  return (meeting?d:d.rows) as Record<string,string>[]
 }})
 const result=query.data||[]
 const personal=result.find(x=>feed.code&&x.staffId===feed.code)
 if(!sample&&(feed.error||!feed.ready))return <p role="status">{feed.error||'Đang tải công việc…'}</p>
 return <motion.section className="nk-hub nk-board" initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.16}}>
 <div className="hub-line today-hero"><div><small>{manager?'QUẢN LÝ KHOA':team?'PHỤ TRÁCH TỔ':'CÁ NHÂN'} · {fmt(day)}</small><h2>{person===who?'Công việc của tôi':person?'Công việc · '+(feed.names[person]||'Nhân viên'):dept?'Tổng quan · '+dept:manager?'Tổng quan điều hành khoa':'Hoạt động tổ phụ trách'}</h2></div>
 <Button variant="outline" size="icon" aria-label="Đổi chế độ sáng tối" onClick={()=>{localStorage.setItem('nk.mode',dark?'light':'dark');theme(!dark)}}>{dark?<Sun size={18}/>:<Moon size={18}/>}</Button></div>
<div className="hub-tools">
{team&&<button aria-pressed={!person&&!dept} onClick={()=>reset('')}>{manager?'Toàn khoa':'Tổ phụ trách'}</button>}
<button aria-pressed={person===who} onClick={()=>reset(who)}>Cá nhân tôi</button>

 {team&&<select aria-label="Tổ chuyên môn" value={dept} onChange={e=>{unit(e.target.value);employee('');select(groups[0])}}><option value="">Tất cả tổ được xem</option>{units.map(k=><option key={k}>{k}</option>)}</select>}
 <select aria-label="Người thực hiện" value={person} onChange={e=>{employee(e.target.value);select(groups[0])}}><option value={who}>Cá nhân tôi</option>{team&&<option value="">{team?'Tất cả trong phạm vi':'Việc tôi tham gia'}</option>}{team&&roster.map(id=><option key={id} value={id}>{feed.names[id]||'Nhân viên'} · {id.slice(0,6)}</option>)}</select>
<button onClick={()=>{feed.refresh();if(daily.isEnabled)void daily.refetch();if(violations.isEnabled)void violations.refetch();if(query.isEnabled)void query.refetch();if(meetings.isEnabled)void meetings.refetch()}}>Làm mới</button>
</div>
<details className="dashPrefs"><summary>Tùy chỉnh tổng quan</summary>
<div className="hub-tools">{['Biểu đồ','Tiến độ theo nhóm','Kế hoạch và KPI','Hiệu suất'].map(k=><label key={k}><input type="checkbox" checked={!fold.includes(k)} onChange={()=>toggle(k)}/> {k}</label>)}<button onClick={()=>collapse([])}>Hiện tất cả các khối</button></div>
 {!sample&&<TodayOptions/>}
</details>
<h3>Cần xử lý · {fmt(day)}</h3>
<div className="hub-cards dashActions">{actions.map(card)}</div>
<div className="hub-tools">{['Chưa đặt hạn','Nhắc việc','Mới giao'].map(k=><button key={k} onClick={()=>go(k)}>{labels[k]||k} · {sets[k].length}</button>)}</div>
 {!sample&&(options.work||options.meetings)&&<div className="personal115">
{options.work&&<section><h3>Việc cần làm hôm nay <b>{myToday.length}</b></h3>
<small>Gồm việc tồn, đến hạn, mới giao và đang trong thời gian thực hiện</small>
{myToday.slice(0,5).map(x=><button key={x.id} onClick={()=>open(x.id)}><span>{x.title}<small>{x.dept} · {x.performers?.map(id=>feed.names[id]).filter(Boolean).join(', ')}</small></span><em style={{color:late(x)?'#c72636':undefined}}>{fmt(due(x))}</em></button>)}
{myToday.length>5&&<button onClick={()=>go('Cần làm hôm nay')}>Xem tất cả →</button>}
 {!myToday.length&&<p>Chưa có việc hôm nay.</p>}</section>}
 {options.meetings&&<section><h3>Họp hôm nay <b>{meetings.data?.length??'—'}</b></h3><small>{fmt(day)} · Giờ Việt Nam</small>
 {meetings.isError?<p>Chưa tải được lịch họp.</p>:meetings.isPending?<p>Đang tải lịch họp…</p>:!meetings.data.length?<p>Không có cuộc họp hôm nay.</p>:meetings.data.slice(0,5).map((m,i)=><a href="/ngoai-khoa?work=meeting" key={i}><time>{new Date(m.starts).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'})}</time>{m.title}</a>)}
 <a href="/ngoai-khoa?work=meeting">Mở lịch họp →</a></section>}</div>}
<h3>Tiến độ công việc · {period}</h3>
 <div className="hub-tools">
 <select aria-label="Thời gian" value={period} onChange={e=>{range(e.target.value);select('Tổng công việc')}}>{['Hôm nay','Tuần này','Tháng này','Quý này','Năm nay','Khoảng ngày','Tất cả'].map(k=><option key={k}>{k}</option>)}</select>
 {period==='Khoảng ngày'&&custom.map((v,i)=><input type="date" aria-label={i?'Đến ngày':'Từ ngày'} key={i} value={v} onChange={e=>{dates(custom.map((a,j)=>j===i?e.target.value:a));select(groups[0])}}/>)}
 <select aria-label="Trạng thái" value={status} onChange={e=>{filter(e.target.value);select(groups[0])}}><option value="">Mọi trạng thái</option>{groups.slice(1,4).map(k=><option key={k}>{k}</option>)}</select>
 </div>
 <p>{invalid?'Vui lòng chọn lại khoảng ngày.':from?'Theo hạn hoàn thành từ '+fmt(from)+' đến '+fmt(to):'Toàn bộ thời gian'}</p>
<div className="hub-cards dashActions">{groups.slice(0,4).map(card)}
<button style={{'--accent':'#6546bd'} as React.CSSProperties} onClick={()=>go('Hoàn thành')}><span>Tỷ lệ hoàn thành</span><b>{scope.length?Math.round(100*sets['Hoàn thành'].length/scope.length)+'%':'—'}</b></button></div>
{!fold.includes('Biểu đồ')&&(
 <div className="insights-grid">
 <section className="hub-panel">
  <h3><ChartColumn size={18}/> Cơ cấu công việc</h3>
  <div className="status-ring">
   {scope.length?<><ResponsiveContainer width="100%" height={164}><PieChart>
    <Pie data={phases} dataKey="value" nameKey="name" innerRadius={55} outerRadius={75} startAngle={90} endAngle={-270} strokeWidth={2} isAnimationActive={false} onClick={(_,i)=>{select(phases[i].name);reveal()}}>
     {phases.map(p=><Cell key={p.name} fill={p.color} cursor="pointer"/>)}
    </Pie></PieChart></ResponsiveContainer><div><b>{Math.round(100*phases[0].value/scope.length)}%</b>hoàn thành</div></>:<p>Chưa có dữ liệu trong kỳ.</p>}
  </div>
  {phases.map(p=><button className="phase-row" key={p.name} onClick={()=>{select(p.name);reveal()}}><i style={{background:p.color}}/>{p.name}<b>{p.value}</b></button>)}
 </section>
  <div className="hub-panel"><div className="hub-line"><h3><ChartColumn size={18}/> Kết quả theo hạn giao</h3><div className="hub-tools">{(team?['Ngày','Tổ']:['Ngày']).map(k=><button key={k} aria-pressed={axis===k} onClick={()=>{chart(k);segmentBy('')}}>{k}</button>)}</div></div>
 <p><span className="bar-key">Còn lại</span> · <span className="bar-key done">Hoàn thành</span> {sets['Hoàn thành'].length}/{scope.length} · {scope.length?Math.round(100*sets['Hoàn thành'].length/scope.length)+'%':'—'}</p>
 {!bars.length&&<p>Không có công việc trong bộ lọc.</p>}{bars.length>0&&<div style={{overflowX:'auto'}}><div style={{minWidth:Math.max(260,bars.length*70)}}><ResponsiveContainer width="100%" height={185}><BarChart maxBarSize={68} data={bars} onClick={e=>{if(e.activeLabel){select(groups[0]);segmentBy(String(e.activeLabel));reveal()}}}><XAxis dataKey="label" tickFormatter={k=>date(k)?fmt(k).slice(0,5):k} fontSize={11}/><YAxis width={30} allowDecimals={false}/><Tooltip/><Bar name="Hoàn thành" dataKey="done" stackId="n" fill="#16a34a"/><Bar name="Còn lại" dataKey="pending" stackId="n" fill="#2563eb" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></div>}
 <details><summary>Chi tiết theo {axis.toLowerCase()}</summary>{bars.map(v=><button key={v.label} onClick={()=>{select(groups[0]);segmentBy(v.label);reveal()}}>{v.label} · {v.done}/{v.pending+v.done}</button>)}</details>
 </div>
</div>
)}
{team&&!person&&!fold.includes('Tiến độ theo nhóm')&&<section className="hub-panel"><h3>Tiến độ theo {byPeople?'nhân viên':'bộ phận'}</h3>
<p>Trong kỳ đã chọn · Cột quá hạn tính đến hôm nay. Việc chung được ghi nhận cho từng người tham gia.</p>
<div className="dashTable"><table><thead><tr><th>{byPeople?'Nhân viên':'Bộ phận'}</th><th>Tổng</th><th>Hoàn thành</th><th>Đang làm</th><th>Chưa làm</th><th>Quá hạn</th><th>Tiến độ</th></tr></thead>
<tbody>{details.map(d=><tr key={d.id}><td><button onClick={()=>{if(byPeople)employee(d.id);else unit(d.id);select(groups[0])}}>{d.name} ↗</button></td><td>{d.total}</td><td>{d.done}</td><td>{d.rows.filter(x=>phase(x)===groups[2]).length}</td><td>{d.rows.filter(x=>phase(x)===groups[3]).length}</td><td style={{color:d.late?'#ce3343':undefined}}>{d.late}</td><td>{d.total?<><progress value={d.done} max={d.total}/> {Math.round(100*d.done/d.total)}%</>:'Chưa có việc trong kỳ'}</td></tr>)}</tbody></table></div>
{!details.length&&<p>Chưa có dữ liệu trong phạm vi này.</p>}</section>}
 <div className="hub-panel" ref={listing} style={{scrollMarginTop:90}}><div className="hub-line"><h3><ListChecks size={18}/> {labels[bucket]||bucket} · {visible.length}</h3>
 <div className="hub-tools">{['Danh sách','Bảng','Kanban','Lịch','Tiến độ'].map(k=><button key={k} aria-pressed={view===k} onClick={()=>tab(k)}>{k}</button>)}</div></div>
 {segment&&<button onClick={()=>segmentBy('')}>{segment} ×</button>}
 {detail&&<p role="status">Mẫu · {detail}</p>}
 {!visible.length?<p>Không có công việc trong nhóm này.</p>:view==='Lịch'?<><Calendar start={due(visible.find(x=>due(x))||visible[0])||day} events={visible.filter(due).map(x=>({id:x.id,title:x.title,date:due(x)}))} open={open}/><p>{visible.filter(x=>!due(x)).length} việc chưa đặt hạn</p></>:view==='Kanban'||view==='Tiến độ'?<div className={view==='Kanban'?'hub-board':'hub-progress'}>{groups.slice(1,4).map(g=>{const items=visible.filter(x=>phase(x)===g);return <div key={g}><strong>{g} · {items.length}</strong><progress value={items.length} max={visible.length}/>{items.map(x=><button key={x.id} onClick={()=>open(x.id)}>{x.title}<small>{fmt(due(x))}</small></button>)}</div>})}</div>:<TaskRows key={bucket+view+segment+period+dept+person+status+from+to} rows={visible} open={open} grid={view==='Bảng'}/>}
 </div>
{!sample&&options.alerts&&<section className="hub-panel">
<div className="hub-line"><h3>Giám sát và chất lượng chuyên môn</h3><input aria-label="Tháng giám sát" type="month" value={qMonth} max={month.slice(0,7)} onChange={e=>setMonth(e.target.value<=month.slice(0,7)?e.target.value:'')}/></div>
<p>{fmt(qStart)} – {fmt(qEnd)} · {person?'Theo nhân viên được đánh giá':dept||'Trong phạm vi được xem'} · Vi phạm chưa xử lý tính đến hôm nay</p>
{daily.isError&&<p role="status">{daily.error.message}</p>}
{person&&!feed.codes[person]?<p>Chưa liên kết mã nhân viên để đối chiếu kết quả.</p>:<>
<div className="dashCounts">
{['Phiếu trong tháng','Tỷ lệ đạt','Tiêu chí chưa đạt',qStart===month?'Phiếu hôm nay':'Có giám sát (ngày)'].map((label,i)=><button key={label} onClick={()=>expandQuality(!qualityOpen)}>{label}<strong>{daily.data?[checks.length,rate(checks),count(checks,'fail'),qStart===month?checks.filter(x=>x.date===day).length:new Set(checks.map(x=>x.date)).size][i]:'—'}</strong></button>)}
<button onClick={()=>onOpen('violations')}>Vi phạm chưa xử lý<strong>{unresolved?.length??'—'}</strong></button>
</div>
{violations.isError&&<p>Không tải được vi phạm trong quyền hiện tại.</p>}
{team&&!person&&daily.data&&<div className="dashTable"><table><thead><tr><th>Bộ phận</th><th>Phiếu</th><th>Đạt</th><th>Tiêu chí chưa đạt</th><th>Chưa xử lý</th></tr></thead><tbody>
{[...new Set([...checks,...(unresolved||[])].map(x=>x.department||''))].map(n=>{const rows=checks.filter(r=>(r.department||'')===n);return <tr key={n}><td>{n||'Chưa gắn tổ'}</td><td>{rows.length}</td><td>{rate(rows)}</td><td>{count(rows,'fail')}</td><td>{unresolved?.filter(r=>(r.department||'')===n).length??'—'}</td></tr>})}
</tbody></table></div>}
<div className="hub-tools"><button onClick={()=>expandQuality(!qualityOpen)}>{qualityOpen?'Thu gọn':'Phân tích phiếu'}</button><button onClick={()=>onOpen('checklists')}>Mở bảng kiểm ↗</button></div>
{qualityOpen&&daily.data&&<MonthlyBreakdown period={qMonth} kind="Giám sát" rows={checks}/>}</>}</section>}
{!fold.includes('Kế hoạch và KPI')&&<>
 {!sample&&<div className="hub-panel"><h3><CalendarDays size={18}/> Kế hoạch, lịch họp và KPI · Trong quyền được xem</h3><div className="hub-tools">{['Hôm nay','Giám sát','Vi phạm','KPI','Tuần','Tháng','Lịch họp'].map(k=><button key={k} aria-pressed={extra===k} onClick={()=>choose(extra===k?'':k)}>{k==='Hôm nay'?k:['KPI','Vi phạm','Giám sát'].includes(k)?k+' tháng':k==='Lịch họp'?'Lịch họp · 48 giờ':'Kế hoạch '+k.toLowerCase()}</button>)}</div>
{extra==='Hôm nay'&&<>
 <details open><summary>Kế hoạch tuần và tháng áp dụng hôm nay · {query.data?.length??'—'}</summary>
 {query.isPending?<p>Đang tải kế hoạch…</p>:query.isError?<p>{query.error.message}</p>:!result.length?<p>Không có kế hoạch trong ngày.</p>:result.map((r,i)=><p key={i}><b>{r.content}</b> · {r.owner} · {r.status} · {fmt(r.toDate)}</p>)}</details></>}
 {extra&&extra!=='Hôm nay'&&(query.isPending?<p>Đang tải…</p>:query.isError?<p role="alert">{query.error.message}</p>:<>
 {extra==='Lịch họp'?<a href="/ngoai-khoa?work=meeting">Mở lịch họp · {result.length} cuộc sắp tới</a>:<button onClick={()=>onOpen(moduleKey)}>{moduleKey==='checklists'?'Mở bảng kiểm':moduleKey==='violations'?'Mở vi phạm':extra==='KPI'?(personal?'Cá nhân · '+personal.total+' điểm · '+personal.ranking:'KPI trong phạm vi được xem'):'Hoàn thành '+result.filter(x=>isWorkEnded(x.status||'')).length+'/'+result.length} ↗</button>}
 {moduleKey!=='plans'?<MonthlyBreakdown kind={extra} key={extra} rows={result}/>:result.map((r,i)=><p key={i}>{extra==='Lịch họp'?new Date(r.starts).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+' · '+r.title:r.content+' · '+r.status}</p>)}</>)}</div>}
</>}
{team&&!sample&&!fold.includes('Hiệu suất')&&<section className="hub-panel"><div className="hub-line"><h3>Hiệu suất và báo cáo riêng</h3><button className="dashOpen" aria-expanded={reports} onClick={()=>{if(!reports)setMonth('');showReports(!reports)}}>{reports?'Thu gọn':'Mở báo cáo theo tổ'}</button></div>
<p>{dept||'Các tổ được phép xem'} · Mỗi báo cáo có bộ lọc riêng</p>
{reports&&<>
 {!sample&&team&&<DynamicPanel key={who+'-'+day} data={{homeOnly:true,checks:todayChecks,staff:daily.data?.staff,todayOptions:options,filters:{department:dept,from:day,to:day}}} query={'module=reports&from='+day+'&to='+day} change={()=>{}}/>}
</>}</section>}
 </motion.section>
}
function TaskRows({rows,open,grid}:{rows:Item[];open:(id:string)=>void;grid:boolean}){
 const columns=useMemo<ColumnDef<Item>[]>(()=>[{accessorKey:'title',header:'Công việc'},{accessorFn:due,header:'Thời hạn',cell:c=>fmt(String(c.getValue()))},{accessorKey:'status',header:'Trạng thái'},{accessorKey:'dept',header:'Tổ'},{accessorKey:'priority',header:'Ưu tiên'}],[])
 const table=useReactTable({data:rows,columns,getCoreRowModel:getCoreRowModel(),getSortedRowModel:getSortedRowModel(),getPaginationRowModel:getPaginationRowModel(),autoResetPageIndex:false,initialState:{pagination:{pageSize:6}}})
 const page=table.getRowModel().rows
 useEffect(()=>{if(table.getState().pagination.pageIndex>=table.getPageCount())table.firstPage()},[rows.length,table])
 return <>{grid?<div style={{overflowX:'auto'}}><table><thead><tr>{table.getFlatHeaders().map(h=><th key={h.id}><button onClick={h.column.getToggleSortingHandler()}>{String(h.column.columnDef.header)} ↕</button></th>)}</tr></thead><tbody>{page.map(r=><tr key={r.id}>{r.getVisibleCells().map((c,i)=><td key={c.id}>{i===0?<button onClick={()=>open(r.original.id)}>{r.original.title}</button>:flexRender(c.column.columnDef.cell,c.getContext())}</td>)}</tr>)}</tbody></table></div>:page.map(({original:x})=><button key={x.id} className="hub-row" onClick={()=>open(x.id)}><b>{x.title}</b><span>{x.dept} · {x.status}</span><span><Clock3 size={14}/> {fmt(due(x))}</span></button>)}
 {table.getPageCount()>1&&<div className="hub-tools"><button disabled={!table.getCanPreviousPage()} onClick={()=>table.previousPage()}>Trước</button>{table.getState().pagination.pageIndex+1}/{table.getPageCount()}<button disabled={!table.getCanNextPage()} onClick={()=>table.nextPage()}>Sau</button></div>}</>
}
