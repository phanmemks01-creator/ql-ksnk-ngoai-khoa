'use client'
import {useState,useEffect,useMemo,useRef} from 'react'
import {TodayOptions,useTodayOptions} from './Today115'
import './overview-dashboard.css'
import dynamic from 'next/dynamic'
import {motion} from 'framer-motion'
import {Moon,Sun,CalendarDays,ArrowUpRight,ListChecks,ChartColumn,Clock3} from 'lucide-react'
import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query'
import {useReactTable,getCoreRowModel,getPaginationRowModel,getSortedRowModel,flexRender,type ColumnDef} from '@tanstack/react-table'
import {PieChart,Pie,Cell,ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip} from 'recharts'
import {DynamicPanel} from './DynamicReports'
import MonthlyBreakdown from './components/MonthlyBreakdown'
import {Button} from './components/ui/button'
import {HomeWorkInbox,useWorkFeed,type Item} from './WorkBoard'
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
 const [period,range]=useState('Tháng này'),[dept,unit]=useState(''),[selection,employee]=useState(''),[status,filter]=useState(''),[bucket,pick]=useState('Tổng công việc'),[view,tab]=useState('Danh sách'),[extra,choose]=useState('Hôm nay'),[detail,inspect]=useState(''),[segment,segmentBy]=useState(''),[custom,dates]=useState([monday,shift(monday,6)])
 const [from,to]=period==='Hôm nay'?[day,day]:period==='Tuần này'?[monday,shift(monday,6)]:period==='Tháng này'?[month,endMonth]:period==='Khoảng ngày'?custom:['','']
 const invalid=period==='Khoảng ngày'&&(!from||!to||from>to)
 const access=useQuery({queryKey:[who,'dashboardMenu'],enabled:!!who&&!sample,queryFn:async({signal})=>{
  const r=await fetch('/api/modules?module=dashboardMenu',{signal,cache:'no-store'})
  if(!r.ok)throw Error('Không tải được quyền tài khoản')
  return await r.json() as {role:string;permissions:Record<string,Record<string,string>>;departments:string[];members:{name:string;id:string;department:string}[]}
 }})
 const role=access.data?.role||(manager?'chief':feed.team?'team':'staff')
 const whole=role==='chief'||role==='head_nurse'
 const rights=access.data?.permissions
 const can=(k:string,action='view')=>!!sample||!!rights?.[k]?.[action]&&rights[k][action]!=='none'
 const team=(whole||role==='team'||role==='deputy')&&(!!sample||['team','hospital'].includes(rights?.tasks?.view||''))
 const review=!!sample||feed.review&&can('tasks','approve')
 const person=team?selection:who
 const managed=access.data?.departments||[]
 const members=access.data?.members||[]
 const roleName=({chief:'TRƯỞNG KHOA',head_nurse:'ĐIỀU DƯỠNG TRƯỞNG',deputy:'PHÓ KHOA',team:'PHỤ TRÁCH TỔ',staff:'NHÂN VIÊN'} as Record<string,string>)[role]
 const scopeName=whole&&rights?.tasks?.view!=='team'?'Toàn khoa':role==='deputy'?'Các tổ phụ trách':managed.length===1?managed[0]:'Tổ phụ trách'
 const all=sample||feed.rows.map(r=>r.item)
 const assigned=(x:Item,id:string)=>x.performers?.includes(id)||(!x.performers?.length&&x.owner_id===id)
 const own=all.filter(x=>assigned(x,who))
 const reminders=can("reminders")?own.filter(x=>x.kind==='reminder'&&!ended(x)&&!x.daily_done_today):[]
 const tasks=all.filter(x=>can('tasks')&&x.kind==='task'&&!/^hủy$/i.test(x.status))
 const units=[...new Set([...tasks.map(x=>x.dept),...members.map(s=>s.department),...managed].filter(Boolean))]
 const memberIds=new Map(Object.entries(feed.codes||{}).map(([id,code])=>[code,id]))
 const roster=[...new Set([...tasks.filter(x=>!dept||x.dept===dept).flatMap(x=>x.performers||[]),...members.filter(m=>!dept||m.department===dept).map(m=>memberIds.get(m.id)).filter((v):v is string=>!!v)])].filter(id=>id!==who)
 const liveTasks=tasks.filter(x=>(!dept||x.dept===dept)&&(!person||assigned(x,person)))
 const pool=liveTasks.filter(x=>!status||phase(x)===status)
 const scope=pool.filter(x=>!invalid&&(!from||due(x)>=from&&due(x)<=to))
 const late=(x:Item)=>!!due(x)&&due(x)<day&&!ended(x)
 const backlog=pool.filter(x=>late(x)&&!!from&&due(x)<from)
 const sets:Record<string,Item[]>={'Tổng công việc':scope,'Hôm nay':liveTasks.filter(x=>due(x)===day&&!ended(x)),'Sắp đến hạn':liveTasks.filter(x=>!ended(x)&&due(x)>day&&due(x)<=shift(day,3)),'Quá hạn':liveTasks.filter(late),'Ưu tiên':liveTasks.filter(x=>high(x)&&!ended(x)),'Nhắc việc':reminders,'Quá hạn kỳ trước':backlog,'Chưa đặt hạn':liveTasks.filter(x=>!due(x)&&!ended(x)),'Mới giao':liveTasks.filter(x=>date(x.assigned)>=shift(day,-6)&&date(x.assigned)<=day).sort((a,b)=>date(b.assigned).localeCompare(date(a.assigned)))}
 for(const k of groups.slice(1,4))sets[k]=scope.filter(x=>phase(x)===k)
 sets['Chờ phê duyệt']=liveTasks.filter(x=>x.waiting&&!ended(x)&&(review||assigned(x,who)))
 const myToday=liveTasks.filter(x=>!ended(x)&&(late(x)||due(x)===day||date(x.assigned)===day||(!!date(x.start||x.assigned)&&date(x.start||x.assigned)<=day&&due(x)>=day))).sort((a,b)=>Number(late(b))-Number(late(a))||Number(high(b))-Number(high(a))||due(a).localeCompare(due(b)))
 sets['Việc cần làm']=myToday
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
 const monthly=useQuery({queryKey:[who,'month-checks',month,day,dept],enabled:!sample&&can('checklists')&&can('checklists','history')&&(team||extra==='Hôm nay'),queryFn:async({signal})=>{
  const res=await fetch('/api/modules?module=checklists&checklistMode=headers&department='+encodeURIComponent(dept)+'&from='+month+'&to='+day,{signal,cache:'no-store'})
  const json=await res.json()
  if(!res.ok||json.canViewChecklistHistory===false||!Array.isArray(json.rows))throw Error('Chưa lấy được số phiếu trong quyền hiện tại.')
  return {staff:(json.staff||[]) as Record<string,string>[],rows:(json.rows as Record<string,string>[]).filter(r=>date(r.date)>=month&&date(r.date)<=day),names:(json.departments||[]).filter((v:unknown)=>typeof v==='string') as string[]}
 }})
 const daily={...monthly,data:monthly.data?{...monthly.data,rows:monthly.data.rows.filter(r=>date(r.date)===day&&(!dept||r.department===dept))}:undefined}
 const {options}=useTodayOptions()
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
   timer=window.setTimeout(()=>{timer=0;if(document.hidden)return;if(options.meetings)void refreshMeetings();if(team&&monthly.isEnabled)void refreshDaily()},5000)
  }
  window.addEventListener('ksnk-live',sync);document.addEventListener('visibilitychange',sync)
  return()=>{clearTimeout(timer);window.removeEventListener('ksnk-live',sync);document.removeEventListener('visibilitychange',sync)}
 },[who,sample,team,options.meetings,refreshMeetings,refreshDaily,monthly.isEnabled])

 const activeToday=alerts?.filter(x=>date(String(x.date||''))===day&&(!dept||x.department===dept))
 const teamNames=[...new Set([...(daily.data?.names||[]),...(daily.data?.rows||[]).map(x=>x.department),...(activeToday||[]).map(x=>String(x.department||'')),...units].filter(x=>!!x&&(!dept||x===dept)))]
 const moduleKey=extra==='Giám sát'?'checklists':extra==='Vi phạm'?'violations':extra==='KPI'?'kpi':'plans'
 const query=useQuery({queryKey:[who,extra,day,dept],enabled:!!extra&&!sample&&(extra==='Lịch họp'||can(moduleKey)),queryFn:async({signal})=>{
  const week=extra==='Tuần',meeting=extra==='Lịch họp'
  const f=extra==='Hôm nay'?day:week?monday:month,t=extra==='Hôm nay'?day:week?shift(monday,6):endMonth
  const r=await fetch(meeting?'/api/resources':'/api/modules?module=' +moduleKey+'&department='+encodeURIComponent(dept)+'&from='+f+'&to='+t+(moduleKey==='checklists'?'&checklistMode=headers':moduleKey!=='plans'||extra==='Hôm nay'?'':'&type='+encodeURIComponent(week?'TUẦN':'THÁNG')),meeting?{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'upcoming',who})}:{signal,cache:'no-store'})
  if(!r.ok)throw Error('Không lấy được dữ liệu trong quyền hiện tại.')
  const d=await r.json()
  if(moduleKey==='checklists'&&d.canViewChecklistHistory===false)throw Error('Tài khoản chưa được cấp quyền xem lịch sử phiếu.')
  return (meeting?d:d.rows) as Record<string,string>[]
 }})
 const result=(query.data||[]).filter(r=>moduleKey==='plans'||extra==='Lịch họp'||((!dept||r.department===dept)&&(!person||!!feed.codes[person]&&r.staffId===feed.codes[person])))
 const personal=person?result.find(x=>feed.codes[person]&&x.staffId===feed.codes[person]):undefined
 if(!sample&&access.isError)return <p role="alert">{access.error.message} <button onClick={()=>access.refetch()}>Thử lại</button></p>
 if(!sample&&(feed.error||!feed.ready||access.isPending))return <p role="status">{feed.error||'Đang tải công việc…'}</p>
 return <motion.section className="nk-hub nk-board" initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.16}}>
 <div className="hub-line today-hero"><div><small>{roleName} · {fmt(day)}</small><h2>{person===who?'Tổng quan · '+(feed.names[who]||'Cá nhân'):person?'Tổng quan · '+(feed.names[person]||'Nhân viên'):dept?'Tổng quan · '+dept:'Tổng quan · '+scopeName}</h2></div>
 <Button variant="outline" size="icon" aria-label="Đổi chế độ sáng tối" onClick={()=>{localStorage.setItem('nk.mode',dark?'light':'dark');theme(!dark)}}>{dark?<Sun size={18}/>:<Moon size={18}/>}</Button></div>
 <div className="hub-tools">
 <select aria-label="Thời gian" value={period} onChange={e=>{range(e.target.value);select('Tổng công việc')}}>{['Hôm nay','Tuần này','Tháng này','Khoảng ngày','Tất cả'].map(k=><option key={k}>{k}</option>)}</select>
 {period==='Khoảng ngày'&&custom.map((v,i)=><input type="date" aria-label={i?'Đến ngày':'Từ ngày'} key={i} value={v} onChange={e=>{dates(custom.map((a,j)=>j===i?e.target.value:a));select(groups[0])}}/>)}
 {team&&<select aria-label="Tổ chuyên môn" value={dept} onChange={e=>{unit(e.target.value);employee('');select(groups[0])}}><option value="">Tất cả tổ được xem</option>{units.map(k=><option key={k}>{k}</option>)}</select>}
 <select aria-label="Người thực hiện" value={person} onChange={e=>{employee(e.target.value);select(groups[0])}}><option value={who}>Cá nhân tôi</option>{team&&<option value="">{dept?'Toàn tổ':scopeName}</option>}{team&&roster.map(id=><option key={id} value={id}>{feed.names[id]||'Nhân viên'}</option>)}</select>
 <select aria-label="Trạng thái" value={status} onChange={e=>{filter(e.target.value);select(groups[0])}}><option value="">Mọi trạng thái</option>{groups.slice(1,4).map(k=><option key={k}>{k}</option>)}</select>
 </div>
 <p>{invalid?'Vui lòng chọn lại khoảng ngày.':from?'Theo hạn hoàn thành từ '+fmt(from)+' đến '+fmt(to):'Toàn bộ thời gian'} · Đến hạn hôm nay, 3 ngày tới, quá hạn và chờ duyệt tính tại thời điểm hiện tại</p>
 {!sample&&<TodayOptions/>}

 {!sample&&(options.work||options.meetings)&&<div className="personal115">
 {options.work&&<section><h3>{person===who?'Việc của tôi hôm nay':person?'Việc hôm nay · '+feed.names[person]:'Việc hôm nay · '+(dept||scopeName)} <b>{myToday.length}</b></h3>
 <small>Quá hạn, đến hạn, mới giao hoặc đang thực hiện trong ngày</small>
 {myToday.slice(0,5).map(x=><button key={x.id} onClick={()=>open(x.id)}><span>{x.title}</span><em data-done={ended(x)}>{x.status||'Mới'}</em></button>)}
 {myToday.length>5&&<button onClick={()=>{select('Việc cần làm');reveal()}}>Xem tất cả {myToday.length} việc →</button>}{!myToday.length&&<p>Chưa có việc hôm nay.</p>}</section>}
 {options.meetings&&<section><h3>Họp hôm nay <b>{meetings.data?.length??'—'}</b></h3><small>{fmt(day)} · Giờ Việt Nam</small>
 {meetings.isError?<p>Chưa tải được lịch họp.</p>:meetings.isPending?<p>Đang tải lịch họp…</p>:!meetings.data.length?<p>Không có cuộc họp hôm nay.</p>:meetings.data.map((m,i)=><a href="/ngoai-khoa?work=meeting" key={i}><time>{new Date(m.starts).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'})}</time>{m.title}</a>)}
 <a href="/ngoai-khoa?work=meeting">Mở lịch họp →</a></section>}</div>}
 <div className="hub-cards" data-review={!!sets['Chờ phê duyệt']}>{groups.filter(g=>sets[g]).map(g=><button key={g} style={{'--accent':colors[groups.indexOf(g)]} as React.CSSProperties} aria-pressed={bucket===g} onClick={()=>{select(g);reveal()}}><span>{g==='Hôm nay'?'Đến hạn hôm nay':g==='Chờ phê duyệt'&&!review?'Việc của tôi chờ duyệt':g}</span><b>{sets[g].length}</b><ArrowUpRight size={15}/></button>)}</div>
 <div className="hub-tools">{['Quá hạn kỳ trước','Chưa đặt hạn','Nhắc việc','Mới giao'].filter(k=>k!=='Nhắc việc'||can('reminders')).map(g=><button key={g} aria-pressed={bucket===g} onClick={()=>{select(g);reveal()}}>{g==='Mới giao'?'Mới giao · 7 ngày':g==='Nhắc việc'?'Nhắc việc cá nhân':g} <b>{sets[g].length}</b></button>)}</div>
 {!sample&&team&&options.alerts&&can('checklists')&&can('checklists','history')&&<section className="hub-panel daily115"><h3>Giám sát và cảnh báo hôm nay · {fmt(day)}</h3>
 <p className="daily115-counts"><span><b>{daily.data?.rows.length??'—'}</b> phiếu giám sát</span><span><b>{activeToday?.length??'—'}</b> cảnh báo cần xử lý</span></p>
 {daily.isError&&<p role="status">{daily.error.message}</p>}
 <div className="daily115-teams">{teamNames.map(n=>{
 const nc=daily.data?.rows.filter(x=>x.department===n).length
 const na=activeToday?.filter(x=>x.department===n)
 return <details key={n}><summary>{n}<strong>{nc??'—'} phiếu</strong><span className={na?.length?'hot':''}>{na?.length??'—'} cảnh báo</span></summary>
 {na?.map((x,i)=><p key={i}>{x.title} · {x.level}</p>)}
 {daily.data&&<MonthlyBreakdown period="Hôm nay" kind="Giám sát" rows={daily.data.rows.filter(x=>x.department===n)}/>}</details>
 })}</div></section>}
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
 {!sample&&<div className="hub-panel"><h3><CalendarDays size={18}/> Chuyên môn và kế hoạch</h3><div className="hub-tools">{['Hôm nay','Giám sát','Vi phạm','KPI','Tuần','Tháng','Lịch họp'].filter(k=>k==='Lịch họp'||can(k==='Giám sát'?'checklists':k==='Vi phạm'?'violations':k==='KPI'?'kpi':'plans')).map(k=><button key={k} aria-pressed={extra===k} onClick={()=>choose(extra===k?'':k)}>{k==='Hôm nay'?k:['KPI','Vi phạm','Giám sát'].includes(k)?k+' tháng':k==='Lịch họp'?'Lịch họp · 48 giờ':'Kế hoạch '+k.toLowerCase()}</button>)}</div>
 {extra==='Hôm nay'&&<>{can('checklists','history')&&<button type="button" onClick={()=>onOpen('checklists')}>Phiếu hôm nay · {daily.data?.rows.length??'—'} ↗</button>}
 <button type="button" onClick={()=>{range('Hôm nay');select('Hôm nay');reveal()}}>Việc đến hạn · {pool.filter(x=>due(x)===day&&!ended(x)).length} ↗</button>
 {daily.data&&<MonthlyBreakdown period="Hôm nay" kind="Giám sát" rows={daily.data.rows}/>}
 {!team&&daily.isError&&<p>{daily.error.message}</p>}
 <details open><summary>Kế hoạch tuần và tháng áp dụng hôm nay · {query.data?.length??'—'}</summary>
 {!can('plans')?<p>Chưa có quyền xem kế hoạch.</p>:query.isPending?<p>Đang tải kế hoạch…</p>:query.isError?<p>{query.error.message}</p>:!result.length?<p>Không có kế hoạch trong ngày.</p>:result.map((r,i)=><p key={i}><b>{r.content}</b> · {r.owner} · {r.status} · {fmt(r.toDate)}</p>)}</details></>}
 {extra&&extra!=='Hôm nay'&&(query.isPending?<p>Đang tải…</p>:query.isError?<p role="alert">{query.error.message}</p>:<>
 {extra==='Lịch họp'?<a href="/ngoai-khoa?work=meeting">Mở lịch họp · {result.length} cuộc sắp tới</a>:<button onClick={()=>onOpen(moduleKey)}>{moduleKey==='checklists'?'Mở bảng kiểm':moduleKey==='violations'?'Mở vi phạm':extra==='KPI'?(personal?(feed.names[person]||'Cá nhân')+' · '+personal.total+' điểm · '+personal.ranking:'KPI trong phạm vi được xem'):'Hoàn thành '+result.filter(x=>isWorkEnded(x.status||'')).length+'/'+result.length} ↗</button>}
 {moduleKey!=='plans'?<MonthlyBreakdown kind={extra} key={extra} rows={result}/>:result.map((r,i)=><p key={i}>{extra==='Lịch họp'?new Date(r.starts).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+' · '+r.title:r.content+' · '+r.status}</p>)}</>)}</div>}
 <div className="hub-panel" ref={listing} style={{scrollMarginTop:90}}><div className="hub-line"><h3><ListChecks size={18}/> {bucket} · {visible.length}</h3>
 <div className="hub-tools">{['Danh sách','Bảng','Kanban','Lịch','Tiến độ'].map(k=><button key={k} aria-pressed={view===k} onClick={()=>tab(k)}>{k}</button>)}</div></div>
 {segment&&<button onClick={()=>segmentBy('')}>{segment} ×</button>}
 {detail&&<p role="status">Mẫu · {detail}</p>}
 {!visible.length?<p>Không có công việc trong nhóm này.</p>:view==='Lịch'?<><Calendar start={due(visible.find(x=>due(x))||visible[0])||day} events={visible.filter(due).map(x=>({id:x.id,title:x.title,date:due(x)}))} open={open}/><p>{visible.filter(x=>!due(x)).length} việc chưa đặt hạn</p></>:view==='Kanban'||view==='Tiến độ'?<div className={view==='Kanban'?'hub-board':'hub-progress'}>{groups.slice(1,4).map(g=>{const items=visible.filter(x=>phase(x)===g);return <div key={g}><strong>{g} · {items.length}</strong><progress value={items.length} max={visible.length}/>{items.map(x=><button key={x.id} onClick={()=>open(x.id)}>{x.title}<small>{fmt(due(x))}</small></button>)}</div>})}</div>:<TaskRows key={bucket+view+segment+period+dept+person+status+from+to} rows={visible} open={open} grid={view==='Bảng'}/>}
 </div>
 {!sample&&<HomeWorkInbox/>}
 {!sample&&team&&can('reports')&&<DynamicPanel key={who+'-'+day+'-'+dept} data={{homeOnly:true,checks:monthly.data?.rows,staff:monthly.data?.staff,todayOptions:options,filters:{department:dept,from:month,to:day}}} query={'module=reports&from='+month+'&to='+day+'&department='+encodeURIComponent(dept)} change={()=>{}}/>}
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
