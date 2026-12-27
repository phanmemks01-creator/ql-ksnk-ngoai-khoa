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
type Props={openAlerts?:()=>void;alerts?:Record<string,any>[];manager:boolean;onOpen:Nav;sample?:Item[]}
export default function Overview(props:Props){
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,staleTime:60000,refetchOnWindowFocus:false}}}))
 return <QueryClientProvider client={client}><Panel {...props}/></QueryClientProvider>
}
function Panel({manager,openAlerts,onOpen,sample,alerts}:Props){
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
 const quarter=day.slice(0,5)+String(1+3*Math.floor((Number(day.slice(5,7))-1)/3)).padStart(2,'0')+'-01'
 const [showSettings,settings]=useState(false),[trend,expand]=useState(false),[kMonth,kSelect]=useState(''),[kpiOpen,kpiToggle]=useState(false)
 const [hidden,hide]=useState<string[]>([]),[prefs,setPrefs]=useState(''),[order,arrange]=useState<string[]>([])
 const prefKey='ksnk:dash-v3:'+who
 useEffect(()=>{if(!who)return
  try{const saved=JSON.parse(localStorage.getItem(prefKey)||'{}');hide(Array.isArray(saved.hide)?saved.hide:[]);arrange(Array.isArray(saved.order)?saved.order:[])}catch{hide([]);arrange([])}
  setPrefs(prefKey)
 },[prefKey,who])
 useEffect(()=>{if(prefs===prefKey)try{localStorage.setItem(prefs,JSON.stringify({order,hide:hidden}))}catch{}},[prefs,prefKey,order,hidden])
 const [near,watch]=useState(typeof IntersectionObserver==='undefined'),anchor=useRef<HTMLDivElement>(null)
 const [showReport,reportToggle]=useState(true)
 const [showChecklist,checklist]=useState('')
 const progress=useQuery({queryKey:[who,'ck-progress',showChecklist],enabled:!!showChecklist&&!sample,queryFn:async({signal})=>{
  const res=await fetch('/api/work-checklist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({thread:showChecklist,op:'list'}),signal})
  if(!res.ok)throw Error('Chưa tải được Checklist')
  const data=await res.json()
  return (data.items||[]) as {completed_at?:string}[]
 }})

 const [period,range]=useState('Tháng này'),[dept,unit]=useState(''),[selection,employee]=useState(''),[status,filter]=useState(''),[bucket,pick]=useState(''),[view,tab]=useState('Danh sách'),[extra,choose]=useState('Hôm nay'),[detail,inspect]=useState(''),[segment,segmentBy]=useState(''),[custom,dates]=useState([monday,shift(monday,6)])
 const [from,to]=period==='Hôm nay'?[day,day]:period==='Tuần này'?[monday,shift(monday,6)]:period==='Tháng này'?[month,endMonth]:period==='Quý này'?[quarter,shift(shift(quarter,95).slice(0,8)+'01',-1)]:period==='Năm nay'?[day.slice(0,4)+'-01-01',day.slice(0,4)+'-12-31']:period==='Khoảng ngày'?custom:['','']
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
 const reminders=can("reminders")?own.filter(x=>x.kind==='reminder'&&!ended(x)&&!x.daily_done_today&&(!date(x.due)||date(x.due)<=day)):[]
 const tasks=[...new Map(all.filter(x=>can('tasks')&&x.kind==='task'&&!/^hủy$/i.test(x.status)).map(x=>[x.id,x] as const)).values()]
 const units=[...new Set([...tasks.map(x=>x.dept),...members.map(s=>s.department),...managed].filter(Boolean))]
 const memberIds=new Map(Object.entries(feed.codes||{}).map(([id,code])=>[code,id]))
 const roster=[...new Set([...tasks.filter(x=>!dept||x.dept===dept).flatMap(x=>x.performers||[]),...members.filter(m=>!dept||m.department===dept).map(m=>memberIds.get(m.id)).filter((v):v is string=>!!v)])].filter(id=>id!==who)
 const liveTasks=tasks.filter(x=>(!dept||x.dept===dept)&&(!person||assigned(x,person)))
 const pool=liveTasks.filter(x=>!status||phase(x)===status)
 const scope=pool.filter(x=>!invalid&&(!from||due(x)>=from&&due(x)<=to))
 const late=(x:Item)=>!!due(x)&&due(x)<day&&!ended(x)

 const sets:Record<string,Item[]>={'Tổng công việc':scope,'Hôm nay':liveTasks.filter(x=>due(x)===day&&!ended(x)),'Sắp đến hạn':liveTasks.filter(x=>!ended(x)&&due(x)>day&&due(x)<=shift(day,3)),'Quá hạn':liveTasks.filter(late),'Ưu tiên':liveTasks.filter(x=>high(x)&&!ended(x)),'Nhắc việc':reminders,'Chưa đặt hạn':liveTasks.filter(x=>!due(x)&&!ended(x)),'Mới giao':liveTasks.filter(x=>date(x.assigned)>=shift(day,-6)&&date(x.assigned)<=day).sort((a,b)=>date(b.assigned).localeCompare(date(a.assigned)))}
 for(const k of groups.slice(1,4))sets[k]=scope.filter(x=>phase(x)===k)
 const waiting=liveTasks.filter(x=>x.waiting&&!ended(x))
 sets['Chờ phê duyệt']=review?waiting:waiting.filter(x=>assigned(x,who))
 sets['Chờ tôi duyệt']=waiting.filter(x=>review?x.reviewer?x.reviewer===feed.code||x.reviewer===who:!!x.reviewerName&&x.reviewerName.trim().toLowerCase()===feed.names[who]?.trim().toLowerCase():assigned(x,who))
 sets['Chưa rõ người duyệt']=review?waiting.filter(x=>!x.reviewer&&!x.reviewerName):[]
 sets['Cần bổ sung']=liveTasks.filter(x=>x.needsUpdate&&!ended(x))
 sets['Chưa xác nhận']=liveTasks.filter(x=>!ended(x)&&x.status==='Mới'&&x.performers?.some(v=>(!person||v===person)&&!x.received_by?.includes(v)))
 const stamped=scope.filter(x=>ended(x)&&due(x)&&date(x.completedOn))
 sets['Đúng hạn']=stamped.filter(x=>date(x.completedOn)<=due(x))
 const ratio=(n:number,total:number)=>total?(100*n/total).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'
 const usable=!!from&&!!to&&validDayRange(from,to)
 function validDayRange(f:string,t:string){return !!date(f)&&!!date(t)&&f<=t}
 const lastDay=usable&&from<=day&&day<to?day:to
 const days=usable?Math.round((Date.parse(lastDay)-Date.parse(from))/86400000)+1:0
 const priorStart=days?shift(from,-days):''
 const prior=days?pool.filter(x=>due(x)>=priorStart&&due(x)<from):[]
 const sameLength=days?scope.filter(x=>due(x)<=lastDay):[]

 const myToday=liveTasks.filter(x=>!ended(x)&&(x.needsUpdate||late(x)||due(x)===day||date(x.assigned)===day||(!!date(x.start||x.assigned)&&date(x.start||x.assigned)<=day&&due(x)>=day))).sort((a,b)=>Number(late(b))-Number(late(a))||Number(high(b))-Number(high(a))||(due(a)||'9999').localeCompare(due(b)||'9999'))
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
 const monthly=useQuery({queryKey:[who,'month-checks',month,day,dept],enabled:!sample&&can('checklists')&&can('checklists','history'),queryFn:async({signal})=>{
  const res=await fetch('/api/modules?module=checklists&checklistMode=headers&department='+encodeURIComponent(dept)+'&from='+month+'&to='+day,{signal,cache:'no-store'})
  const json=await res.json()
  if(!res.ok||json.canViewChecklistHistory===false||!Array.isArray(json.rows))throw Error('Chưa lấy được số phiếu trong quyền hiện tại.')
  return {staff:(json.staff||[]) as Record<string,string>[],rows:(json.rows as Record<string,string>[]).filter(r=>date(r.date)>=month&&date(r.date)<=day),names:(json.departments||[]).filter((v:unknown)=>typeof v==='string') as string[]}
 }})

 const {options}=useTodayOptions()
 const meetings=useQuery({queryKey:[who,'todayMeetings',day],enabled:!!who&&!sample&&options.meetings,refetchOnWindowFocus:true,queryFn:async({signal})=>{
  const res=await fetch('/api/resources',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'todayMeetings',who})})
  if(!res.ok)throw Error('Chưa tải được lịch họp')
  const rows=await res.json()
  if(!Array.isArray(rows))throw Error('Lịch họp không hợp lệ')
  return rows as {title:string;starts:string}[]
 }})
 const refreshDaily=monthly.refetch,refreshMeetings=meetings.refetch
 useEffect(()=>{
  if(sample||!who)return
  let timer=0
  function sync(){
   if(document.hidden||timer)return
   timer=window.setTimeout(()=>{timer=0;if(document.hidden)return;if(options.meetings)void refreshMeetings();if(monthly.isEnabled&&document.visibilityState==="visible")void refreshDaily()},5000)
  }
  window.addEventListener('ksnk-live',sync);document.addEventListener('visibilitychange',sync)
  return()=>{clearTimeout(timer);window.removeEventListener('ksnk-live',sync);document.removeEventListener('visibilitychange',sync)}
 },[who,sample,team,options.meetings,refreshMeetings,refreshDaily,monthly.isEnabled])



 const moduleKey='plans' as const
 const query=useQuery({queryKey:[who,extra,day,dept],enabled:!!extra&&!sample&&!hidden.includes('Kế hoạch')&&(extra==='Lịch họp'||can(moduleKey)),queryFn:async({signal})=>{
  const week=extra==='Tuần',meeting=extra==='Lịch họp'
  const f=extra==='Hôm nay'?day:week?monday:month,t=extra==='Hôm nay'?day:week?shift(monday,6):endMonth
  const r=await fetch(meeting?'/api/resources':'/api/modules?module=' +moduleKey+'&dashboard=1&department='+encodeURIComponent(dept)+'&from='+f+'&to='+t+(extra==='Hôm nay'?'':'&type='+encodeURIComponent(week?'TUẦN':'THÁNG')),meeting?{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'upcoming',who})}:{signal,cache:'no-store'})
  if(!r.ok)throw Error('Không lấy được dữ liệu trong quyền hiện tại.')
  const d=await r.json()

  return (meeting?d:d.rows) as Record<string,string>[]
 }})
 const result=(query.data||[]).filter(r=>extra==='Lịch họp'||((!dept||r.department===dept)&&(!person||!team||!!feed.names[person]&&String(r.owner||'').split(/[,;\n]/).some(v=>v.trim()===feed.names[person]))))

 const showQuality=!sample&&options.alerts&&!hidden.includes('Chuyên môn')
 const violations=useQuery({queryKey:[who,'open-violations',day,dept],enabled:showQuality&&can('violations'),queryFn:async({signal})=>{
  const res=await fetch('/api/modules?module=violations&dashboard=1&to='+day+'&department='+encodeURIComponent(dept),{signal,cache:'no-store'})
  if(!res.ok)throw Error('Chưa tải được vi phạm.')
  const data=await res.json()
  if(!Array.isArray(data.rows))throw Error('Thiếu dữ liệu vi phạm.')
  return data.rows as Record<string,string>[]
 }})
 const [analysis,setAnalysis]=useState('')
 useEffect(()=>{
  if(!violations.isEnabled)return
  const refresh=()=>{if(!document.hidden&&Date.now()-violations.dataUpdatedAt>60000)void violations.refetch()}
  document.addEventListener('visibilitychange',refresh)
  return ()=>document.removeEventListener('visibilitychange',refresh)
 },[violations.isEnabled,violations.dataUpdatedAt,violations.refetch])
 const linked=!person||!!feed.codes?.[person]
 const matches=(r:Record<string,string>)=>(!dept||r.department===dept)&&(!person||linked&&r.staffId===feed.codes[person])
 const checks=monthly.data?.rows.filter(matches)
 const issues=violations.data?.filter(matches)
 const outstanding=issues?.filter(r=>['Chưa xử lý','Đang xử lý'].includes(r.status))
 const sum=(key:string)=>checks?.reduce((v,r)=>v+(Number(r[key])||0),0)||0
 const canCheck=can('checklists')&&can('checklists','history')
 const compareTeams=whole&&!dept&&rights?.tasks?.view!=='team'||role==='deputy'&&!dept&&managed.length>1
 const compare=team&&!person?(compareTeams?units.filter((x):x is string=>!!x).map(u=>({name:u,match:(x:Item)=>x.dept===u,show:()=>{unit(u);employee('');select('')}})):
 [...new Set([...roster,...(liveTasks.some(x=>assigned(x,who))||members.some(m=>(!dept||m.department===dept)&&m.id===feed.codes?.[who])?[who]:[])])].map(id=>({name:feed.names[id]||'Nhân viên',match:(x:Item)=>!!assigned(x,id),show:()=>{employee(id);select('')}}))):[]
 const actions=['Quá hạn','Chờ phê duyệt','Hôm nay','Sắp đến hạn','Ưu tiên']
 const label=(g:string)=>g==='Hôm nay'?'Đến hạn hôm nay':g==='Ưu tiên'?'Ưu tiên cao':g==='Chờ phê duyệt'&&!review?'Việc tôi chờ duyệt':g==='Nhắc việc'?'Nhắc việc của tôi':g
 const tile=(g:string)=><button title={g==="Sắp đến hạn"?"Trong 3 ngày tiếp theo":g==="Chờ phê duyệt"&&review?"Tất cả yêu cầu trong phạm vi đang xem":label(g)} key={g} style={{'--accent':colors[groups.indexOf(g)]} as React.CSSProperties} aria-pressed={bucket===g} onClick={()=>{select(g);reveal()}}><span>{label(g)}</span><b>{sets[g].length}</b><ArrowUpRight size={15}/></button>

 const kStart=(kMonth||month.slice(0,7))+'-01',kEnd=shift(shift(kStart,32).slice(0,8)+'-01',-1)
 const kpi=useQuery({queryKey:[who,'scores',dept,kStart],enabled:can('kpi')&&kpiOpen&&!sample&&!hidden.includes('KPI'),queryFn:async({signal})=>{
  const r=await fetch('/api/modules?module=kpi&dashboard=1&from='+kStart+'&to='+kEnd+'&department='+encodeURIComponent(dept),{signal})
  if(!r.ok)throw Error('Không đọc được KPI')
  return await r.json() as {rows:Record<string,any>[];saved:Record<string,any>[]}
 }})
 const scores=(kpi.data?.rows||[]).filter(matches)
 const failures=useQuery({queryKey:[who,dept,person,day,'top-five'],enabled:canCheck&&linked&&analysis==='top'&&!sample&&showQuality,queryFn:async({signal})=>{
  const r=await fetch('/api/modules?module=checklists&dashboard=1&topFailures=1&from='+month+'&to='+day+'&department='+encodeURIComponent(dept)+'&staffCode='+encodeURIComponent(person?feed.codes[person]:''),{signal})
  if(!r.ok)throw Error('Không tải được tiêu chí')
  const data=await r.json()
  if(!Array.isArray(data.top))throw Error('Chưa có quyền phân tích')
  return data.top as [string,number][]
 }})
 const summary=compare.map(g=>{const rows=scope.filter(g.match);return {...g,n:rows.length,done:rows.filter(ended).length}}).sort((x,y)=>y.n-x.n)
 const watchList=summary.map(g=>({...g,late:sets['Quá hạn'].filter(g.match).length})).sort((a,b)=>b.late-a.late)
 const panels=[...(team?['Chuyên môn','Kế hoạch']:['Kế hoạch','Chuyên môn']),...(can('kpi')?['KPI']:[]),'Trao đổi']
 const ordered=[...new Set([...order.filter(k=>panels.includes(k)),...panels])]
 const canReport=team&&can('reports')
 useEffect(()=>{
  if(!canReport||!showReport||!anchor.current||near)return
  if(typeof IntersectionObserver==='undefined'){watch(true);return}
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){watch(true);observer.disconnect()}},{rootMargin:'400px'})
  observer.observe(anchor.current);return ()=>observer.disconnect()
 },[canReport,showReport,near,feed.ready,access.isPending])
 const refresh=()=>{feed.refresh();void access.refetch();if(monthly.isEnabled)void monthly.refetch();if(meetings.isEnabled)void meetings.refetch();if(violations.isEnabled)void violations.refetch();if(query.isEnabled)void query.refetch();if(kpi.isEnabled)void kpi.refetch();if(failures.isEnabled)void failures.refetch()}

 const quality=(showQuality&&(canCheck||can('violations'))&&<section className="hub-panel daily115 flowQuality">
 <div className="hub-line"><h3>Giám sát và vi phạm chuyên môn</h3><small>{fmt(month)} – {fmt(day)} · {person?'Theo người được đánh giá':dept||scopeName}</small></div>
 {!linked?<p>Chưa liên kết mã nhân viên để đối chiếu số liệu.</p>:<>
 <div className="flowMetrics">
 {canCheck&&<><button onClick={()=>setAnalysis(analysis==='checks'?'':'checks')}>Phiếu tháng này<b>{checks?.length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='today'?'':'today')}>Phiếu hôm nay<b>{checks?.filter(r=>date(r.date)===day).length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='checks'?'':'checks')}>Tỷ lệ đạt<b>{sum('applied')?(sum('pass')*100/sum('applied')).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='checks'?'':'checks')}>Tiêu chí chưa đạt<b>{checks?sum('fail'):'—'}</b></button></>}
 {can('violations')&&<><button onClick={()=>setAnalysis(analysis==='issues'?'':'issues')}>Vi phạm tháng này<b>{issues?.filter(r=>date(r.date)>=month&&date(r.date)<=day).length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='open'?'':'open')}>Còn tồn mọi kỳ<b>{outstanding?.length??'—'}</b></button></>}
 </div>
 {monthly.isError&&<p role="alert">{monthly.error.message}</p>}{violations.isError&&<p role="alert">{violations.error.message}</p>}
 {canCheck&&checks&&['checks','today'].includes(analysis)&&<MonthlyBreakdown key={analysis+dept+person} period={analysis==='today'?'Hôm nay':'Tháng này'} kind="Giám sát" rows={analysis==='today'?checks.filter(r=>date(r.date)===day):checks}/>}
 {can('violations')&&issues&&['issues','open'].includes(analysis)&&<MonthlyBreakdown key={analysis+dept+person} period={analysis==='open'?'Tồn mọi kỳ':'Tháng này'} kind="Vi phạm" rows={analysis==='open'?outstanding||[]:issues.filter(r=>date(r.date)>=month&&date(r.date)<=day)}/>}
 </>}{analysis==='top'&&linked&&canCheck&&<div>{failures.isPending?'Đang phân tích…':failures.isError?failures.error.message:failures.data.length?<ol>{failures.data.map(([k,n])=><li key={k}>{k} · <b>{n} lần</b></li>)}</ol>:'Chưa ghi nhận tiêu chí không đạt.'}</div>}
 <div className="hub-tools">{canCheck&&linked&&<button onClick={()=>setAnalysis("top")}>5 tiêu chí chưa đạt nhiều nhất</button>}{canCheck&&<button onClick={()=>onOpen('checklists')}>Bảng kiểm giám sát ↗</button>}{can('violations')&&<button onClick={()=>onOpen('violations')}>Lỗi đột xuất / Vi phạm ↗</button>}{analysis&&<button onClick={()=>setAnalysis('')}>Thu gọn</button>}</div>
 </section>)
 if(!sample&&access.isError)return <p role="alert">{access.error.message} <button onClick={()=>access.refetch()}>Thử lại</button></p>
 if(!sample&&(feed.error||!feed.ready||access.isPending))return <p role="status">{feed.error||'Đang tải công việc…'}</p>
 return <motion.section className="nk-hub nk-board dashboard26" initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.16}}>
<div className="d26head"><div><small>{roleName}　·　{fmt(day)}　·　{feed.names[who]}</small>
<h2>{person===who?'Công việc của tôi':person?'Công việc · '+feed.names[person]:dept?'Hoạt động · '+dept:whole?'Tổng quan điều hành khoa':role==='deputy'?'Hoạt động phụ trách':'Tổng quan hoạt động tổ'}</h2></div>
<div className="d26control">{team&&<>
 {team&&<select aria-label="Tổ chuyên môn" value={dept} onChange={e=>{unit(e.target.value);employee('');select('')}}><option value="">{scopeName}</option>{units.map(k=><option key={k}>{k}</option>)}</select>}
 <select aria-label="Người thực hiện" value={person} onChange={e=>{employee(e.target.value);if(e.target.value===who)unit('');select('')}}><option value={who}>Cá nhân tôi</option>{team&&<option value="">Tất cả nhân viên</option>}{team&&roster.map(id=><option key={id} value={id}>{feed.names[id]||'Nhân viên'}</option>)}</select>
</>}
<button onClick={refresh} aria-label="Làm mới" title="Làm mới">↻</button><button aria-label="Tùy chỉnh tổng quan" title="Tùy chỉnh tổng quan" onClick={()=>settings(!showSettings)}>⚙</button>
 <Button variant="outline" size="icon" aria-label="Đổi chế độ sáng tối" onClick={()=>{localStorage.setItem('nk.mode',dark?'light':'dark');theme(!dark)}}>{dark?<Sun size={18}/>:<Moon size={18}/>}</Button></div>
</div>
{showSettings&&<section className="hub-panel d26settings"><h3>Bố cục của tôi</h3>
{ordered.map((k,i)=><div className="hub-line" key={k}><label><input type="checkbox" checked={!hidden.includes(k)} onChange={()=>hide(hidden.includes(k)?hidden.filter(x=>x!==k):[...hidden,k])}/> {k}</label><button disabled={!i} onClick={()=>{const v=[...ordered];[v[i],v[i-1]]=[v[i-1],v[i]];arrange(v)}}>↑ Đưa lên</button></div>)}
<button onClick={()=>{hide([]);arrange([])}}>Khôi phục thứ tự và các khối</button><TodayOptions/></section>}
<div className="hub-line d26title"><h3>Cần xử lý ngay</h3>{openAlerts&&can('alerts')&&<button onClick={openAlerts}>{alerts?alerts.length+' cảnh báo · '+alerts.filter(x=>!x.isRead).length+' chưa đọc':'Xem cảnh báo'} →</button>}</div>
<div className="hub-cards flowFive">{actions.map(tile)}</div>
<div className="d26context"><span>Các nhóm có thể trùng việc · Sắp đến hạn trong 3 ngày tới</span>{watchList[0]?.late>0&&<button onClick={watchList[0].show}>{watchList[0].name} · {watchList[0].late} việc quá hạn ↗</button>}</div>
<div className="d26today">
{options.work&&<section className="hub-panel"><div className="hub-line"><h3>Việc hôm nay</h3><button onClick={()=>{select('Việc cần làm');reveal()}}>Xem tất cả ({myToday.length}) →</button></div>
{myToday.slice(0,5).map(x=><div key={x.id} className="d26row"><button className="d26task" onClick={()=>open(x.id)}>
<strong data-tone={late(x)?'late':due(x)===day?'today':'next'}>{x.title}</strong>
<small>{x.dept||x.lead||x.status}</small><time data-tone={late(x)?'late':due(x)===day?'today':'next'}>{late(x)?'Quá hạn · ':''}{fmt(due(x))}</time></button>
<button className="d26ck" title="Tiến độ Checklist" aria-label={'Checklist · '+x.title} onClick={()=>checklist(showChecklist===x.id?'':x.id)}><ListChecks size={16}/></button>
{showChecklist===x.id&&<small>{progress.isPending?'Đang tải…':progress.isError?progress.error.message:progress.data.length?'Checklist · '+progress.data.filter(v=>v.completed_at).length+'/'+progress.data.length:'Chưa có Checklist'}</small>}</div>)}
{!myToday.length&&<p>Không có việc cần xử lý hôm nay.</p>}</section>}
{(options.meetings||can('reminders'))&&<section className="hub-panel"><div className="hub-line"><h3>{options.meetings?'Lịch họp hôm nay':'Nhắc việc cá nhân'}</h3>{options.meetings&&<a href="/ngoai-khoa?work=meeting">Mở lịch ↗</a>}</div>
{options.meetings&&<div className="d26meet">
 {meetings.isError?<p>Chưa tải được lịch họp.</p>:meetings.isPending?<p>Đang tải lịch họp…</p>:!meetings.data.length?<p>Không có cuộc họp hôm nay.</p>:meetings.data.slice(0,5).map((m,i)=><a href="/ngoai-khoa?work=meeting" key={i}><time>{new Date(m.starts).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'})}</time>{m.title}</a>)}
</div>}
{reminders.slice(0,3).map(x=><button className="d26rem" key={x.id} onClick={()=>open(x.id)}>Nhắc · {x.title}</button>)}
{!options.meetings&&!reminders.length&&<p>Chưa có nhắc việc hôm nay.</p>}</section>}</div>
<div className="d26quick">{[...(review?['Chờ tôi duyệt']:[]),'Nhắc việc','Chưa xác nhận','Cần bổ sung','Chưa rõ người duyệt','Chưa đặt hạn','Mới giao'].filter(k=>sets[k].length>0).map(k=><button key={k} onClick={()=>{select(k);reveal()}}>{k==='Mới giao'?'Mới giao · 7 ngày':label(k)} <b>{sets[k].length}</b></button>)}</div>
{bucket&&<>
 <div className="hub-panel" ref={listing} style={{scrollMarginTop:90}}><div className="hub-line"><h3><ListChecks size={18}/> {label(bucket)} · {visible.length}</h3><button className="flowClose" onClick={()=>select('')}>Đóng ×</button>
 <div className="hub-tools">{['Danh sách','Bảng','Kanban','Lịch','Tiến độ'].map(k=><button key={k} aria-pressed={view===k} onClick={()=>tab(k)}>{k}</button>)}</div></div>
 {segment&&<button onClick={()=>segmentBy('')}>{segment} ×</button>}
 {detail&&<p role="status">Mẫu · {detail}</p>}
 {!visible.length?<p>Không có công việc trong nhóm này.</p>:view==='Lịch'?<><Calendar start={due(visible.find(x=>due(x))||visible[0])||day} events={visible.filter(due).map(x=>({id:x.id,title:x.title,date:due(x)}))} open={open}/><p>{visible.filter(x=>!due(x)).length} việc chưa đặt hạn</p></>:view==='Kanban'||view==='Tiến độ'?<div className={view==='Kanban'?'hub-board':'hub-progress'}>{groups.slice(1,4).map(g=>{const items=visible.filter(x=>phase(x)===g);return <div key={g}><strong>{g} · {items.length}</strong><progress value={items.length} max={visible.length}/>{items.map(x=><button key={x.id} onClick={()=>open(x.id)}>{x.title}<small>{fmt(due(x))}</small></button>)}</div>})}</div>:<TaskRows key={bucket+view+segment+period+dept+person+status+from+to} rows={visible} open={open} grid={view==='Bảng'}/>}
 </div>
</>}
<div className="hub-line"><h3>Tiến độ công việc</h3>
 <div className="hub-tools">
 <select aria-label="Thời gian" value={period} onChange={e=>{range(e.target.value);select('')}}>{['Hôm nay','Tuần này','Tháng này','Quý này','Năm nay','Khoảng ngày','Tất cả'].map(k=><option key={k}>{k}</option>)}</select>
 {period==='Khoảng ngày'&&custom.map((v,i)=><input type="date" aria-label={i?'Đến ngày':'Từ ngày'} key={i} value={v} onChange={e=>{dates(custom.map((a,j)=>j===i?e.target.value:a));select('')}}/>)}
 <select aria-label="Trạng thái" value={status} onChange={e=>{filter(e.target.value);select('')}}><option value="">Mọi trạng thái</option>{groups.slice(1,4).map(k=><option key={k}>{k}</option>)}</select>
</div></div>
{invalid?<p role="alert">Vui lòng chọn lại khoảng ngày.</p>:<>
<section className="d26strip">{groups.slice(0,4).map((k,i)=><button key={k} onClick={()=>{select(k);reveal()}}><b style={{color:colors[i]}}>{sets[k].length}</b>{['Tổng công việc','Hoàn thành','Đang thực hiện','Chưa thực hiện'][i]}</button>)}
<button onClick={()=>{select('Hoàn thành');reveal()}}><b>{ratio(sets['Hoàn thành'].length,scope.length)}</b>Tỷ lệ hoàn thành<progress max={scope.length||1} value={sets['Hoàn thành'].length}/></button></section>

 <div className="insights-grid">
 <section className="hub-panel">
  <h3><ChartColumn size={18}/> Cơ cấu công việc</h3>
  <div className="status-ring">
   {scope.length?<><ResponsiveContainer width="100%" height={164}><PieChart>
    <Pie data={phases} dataKey="value" nameKey="name" innerRadius={55} outerRadius={75} startAngle={90} endAngle={-270} strokeWidth={2} isAnimationActive={false} onClick={(_,i)=>{select(phases[i].name);reveal()}}>
     {phases.map(p=><Cell key={p.name} fill={p.color} cursor="pointer"/>)}
    </Pie></PieChart></ResponsiveContainer><div><b>{Math.round(100*phases[0].value/scope.length)}%</b>hoàn thành</div></>:<p>Chưa có dữ liệu trong kỳ.</p>}
  </div>
  {phases.map(p=><button className="phase-row" key={p.name} onClick={()=>{select(p.name);reveal()}}><i style={{background:p.color}}/>{p.name}<b>{p.value} · {ratio(p.value,scope.length)}</b></button>)}
 </section>
{summary.length?<section className="hub-panel"><h3>Tiến độ theo {compareTeams?'bộ phận':'nhân viên'}</h3><div className="d26bars">{summary.map((g,i)=><button key={i} title={g.done+'/'+g.n+' hoàn thành'} onClick={g.show}><span>{g.name}</span><progress value={g.done} max={g.n||1}/><b>{ratio(g.done,g.n)}</b></button>)}</div></section>:<>
  <div className="hub-panel"><div className="hub-line"><h3><ChartColumn size={18}/> Kết quả theo hạn giao</h3><div className="hub-tools">{(team?['Ngày','Tổ']:['Ngày']).map(k=><button key={k} aria-pressed={axis===k} onClick={()=>{chart(k);segmentBy('')}}>{k}</button>)}</div></div>
 <p><span className="bar-key">Còn lại</span> · <span className="bar-key done">Hoàn thành</span> {sets['Hoàn thành'].length}/{scope.length} · {scope.length?Math.round(100*sets['Hoàn thành'].length/scope.length)+'%':'—'}</p>
 {!bars.length&&<p>Không có công việc trong bộ lọc.</p>}{bars.length>0&&<div style={{overflowX:'auto'}}><div style={{minWidth:Math.max(260,bars.length*70)}}><ResponsiveContainer width="100%" height={185}><BarChart maxBarSize={68} data={bars} onClick={e=>{if(e.activeLabel){select(groups[0]);segmentBy(String(e.activeLabel));reveal()}}}><XAxis dataKey="label" tickFormatter={k=>date(k)?fmt(k).slice(0,5):k} fontSize={11}/><YAxis width={30} allowDecimals={false}/><Tooltip/><Bar name="Hoàn thành" dataKey="done" stackId="n" fill="#16a34a"/><Bar name="Còn lại" dataKey="pending" stackId="n" fill="#2563eb" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></div>}
 <details><summary>Chi tiết theo {axis.toLowerCase()}</summary>{bars.map(v=><button key={v.label} onClick={()=>{select(groups[0]);segmentBy(v.label);reveal()}}>{v.label} · {v.done}/{v.pending+v.done}</button>)}</details>
 </div>
</>}</div>
<div className="hub-line"><small>{from?'Theo hạn '+fmt(from)+' – '+fmt(to):'Tất cả thời gian'}</small><button className="d26more" onClick={()=>expand(!trend)}>{trend?'Thu gọn':'Phân tích tiến độ và so sánh kỳ'} ↗</button></div>
{trend&&<section className="hub-panel"><div className="hub-tools"><button onClick={()=>{select('Đúng hạn');reveal()}}>Đúng hạn · {ratio(sets['Đúng hạn'].length,stamped.length)} ({sets['Đúng hạn'].length}/{stamped.length})</button></div>
<small>Chỉ tính việc có hạn và ngày hoàn thành. {sets['Hoàn thành'].length-stamped.length} việc hoàn thành chưa đủ dữ liệu.</small>
{days>0&&<p>So sánh theo hạn hoàn thành · {fmt(from)} – {fmt(lastDay)} có <b>{sameLength.filter(ended).length}/{sameLength.length}</b> việc đã xong. Kỳ trước {fmt(priorStart)} – {fmt(shift(from,-1))} có <b>{prior.filter(ended).length}/{prior.length}</b> việc đã xong.</p>}
{summary.length>0&&<>
  <div className="hub-panel"><div className="hub-line"><h3><ChartColumn size={18}/> Kết quả theo hạn giao</h3><div className="hub-tools">{(team?['Ngày','Tổ']:['Ngày']).map(k=><button key={k} aria-pressed={axis===k} onClick={()=>{chart(k);segmentBy('')}}>{k}</button>)}</div></div>
 <p><span className="bar-key">Còn lại</span> · <span className="bar-key done">Hoàn thành</span> {sets['Hoàn thành'].length}/{scope.length} · {scope.length?Math.round(100*sets['Hoàn thành'].length/scope.length)+'%':'—'}</p>
 {!bars.length&&<p>Không có công việc trong bộ lọc.</p>}{bars.length>0&&<div style={{overflowX:'auto'}}><div style={{minWidth:Math.max(260,bars.length*70)}}><ResponsiveContainer width="100%" height={185}><BarChart maxBarSize={68} data={bars} onClick={e=>{if(e.activeLabel){select(groups[0]);segmentBy(String(e.activeLabel));reveal()}}}><XAxis dataKey="label" tickFormatter={k=>date(k)?fmt(k).slice(0,5):k} fontSize={11}/><YAxis width={30} allowDecimals={false}/><Tooltip/><Bar name="Hoàn thành" dataKey="done" stackId="n" fill="#16a34a"/><Bar name="Còn lại" dataKey="pending" stackId="n" fill="#2563eb" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></div>}
 <details><summary>Chi tiết theo {axis.toLowerCase()}</summary>{bars.map(v=><button key={v.label} onClick={()=>{select(groups[0]);segmentBy(v.label);reveal()}}>{v.label} · {v.done}/{v.pending+v.done}</button>)}</details>
 </div>
</>}</section>}
{compare.length>0&&<section className="hub-panel"><h3>{compareTeams?'Tiến độ theo bộ phận':'Tiến độ theo nhân viên'}</h3>
<div className="flowTable"><table><thead><tr><th>{compareTeams?'Bộ phận':'Nhân viên'}</th><th>Tổng</th><th>Hoàn thành</th><th>Đang làm</th><th>Chưa làm</th><th>Quá hạn hiện tại</th><th>Tiến độ</th></tr></thead>
<tbody>{compare.map((g,i)=>{const rows=scope.filter(g.match),n=rows.filter(ended).length,l=sets['Quá hạn'].filter(g.match).length;return <tr key={i}><td><button onClick={g.show}>{g.name} ↗</button></td><td>{rows.length}</td><td>{n}</td><td>{rows.filter(x=>phase(x)===groups[2]).length}</td><td>{rows.filter(x=>phase(x)===groups[3]).length}</td><td style={{color:l?'#d03344':undefined}}>{l}</td><td>{rows.length?<><progress value={n} max={rows.length}/> {Math.round(100*n/rows.length)}%</>:'—'}</td></tr>})}</tbody></table></div>
<small>Quá hạn tính đến hôm nay, gồm cả kỳ trước.{!compareTeams?' Việc chung được ghi nhận cho từng người tham gia.':''}</small></section>}
</>}
{ordered.filter(k=>!hidden.includes(k)).map(k=>{
 if(k==='Chuyên môn')return <div key={k} style={{display:'contents'}}>{quality}</div>
 if(k==='Trao đổi')return !sample&&<HomeWorkInbox key={k}/>
 if(k==='KPI')return <section className="hub-panel" key={k}><div className="hub-line"><h3>KPI 100 điểm</h3><div className="hub-tools"><input type="month" aria-label="Tháng đánh giá" value={kStart.slice(0,7)} max={month.slice(0,7)} onChange={e=>{kSelect(e.target.value<=month.slice(0,7)?e.target.value:'');kpiToggle(true)}}/><button onClick={()=>kpiToggle(!kpiOpen)}>{kpiOpen?'Thu gọn':'Xem điểm'}</button><button onClick={()=>onOpen('kpi')}>Mở KPI ↗</button></div></div>
 {kpiOpen&&(!linked?<p>Chưa liên kết mã nhân viên.</p>:kpi.isError?<p>{kpi.error.message}</p>:kpi.isPending?<p>Đang tải…</p>:!scores.length?<p>Chưa có dữ liệu đánh giá.</p>:<div className="flowTable"><table><thead><tr><th>Nhân viên</th><th>Giao việc</th><th>Giám sát</th><th>Vi phạm</th><th>Tạm tính</th><th>Kỳ đã lưu</th></tr></thead><tbody>{scores.map((r,i)=>{const saved=kpi.data?.saved.filter(x=>x.staffId===r.staffId&&r.staffId).sort((x,y)=>Number(y.row)-Number(x.row))[0]
 return <tr key={i}><td>{r.name}</td><td>{r.taskScore}</td><td>{r.checklistScore}</td><td>{r.violationScore}</td><td><progress value={Math.max(0,Number(r.total))} max={Math.max(100,Number(r.total))}/> {r.total} · {r.ranking}</td><td>{saved?saved.total+' · '+saved.ranking:'Chưa lưu'}</td></tr>})}</tbody></table></div>)}</section>
 return !sample&&<section key={k} className="hub-panel"><div className="hub-line"><h3><CalendarDays size={18}/> Kế hoạch và lịch họp</h3><div className="hub-tools">{['Hôm nay','Tuần','Tháng','Lịch họp'].filter(x=>x==='Lịch họp'||can('plans')).map(x=><button key={x} aria-pressed={x===extra} onClick={()=>choose(x)}>{x}</button>)}{can('plans')&&<button onClick={()=>onOpen('plans')}>Mở kế hoạch ↗</button>}</div></div>
 {!can('plans')&&extra!=='Lịch họp'?null:query.isPending?<p>Đang tải…</p>:query.isError?<p>{query.error.message}</p>:<>
 {extra!=='Lịch họp'&&<p>{result.filter(x=>isWorkEnded(x.status||'')).length}/{result.length} kế hoạch hoàn thành · {result.filter(x=>!isWorkEnded(x.status||'')&&x.toDate&&x.toDate<day).length} quá hạn</p>}
 {result.map((r,i)=><p key={i}>{extra==='Lịch họp'?new Date(r.starts).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+' · '+r.title:r.content+' · '+r.owner+' · '+r.status+' · '+fmt(r.toDate)}</p>)}</>}</section>
})}
{!sample&&canReport&&<div ref={anchor} className="d26bottom"><div className="hub-line"><small>Hiệu suất tháng này · {fmt(month)} – {fmt(day)} · {dept||scopeName}</small><button onClick={()=>reportToggle(!showReport)}>{showReport?'Thu gọn':'Hiện báo cáo'}</button></div>{showReport&&near&&
<DynamicPanel key={who+'-'+day+'-'+dept} data={{homeOnly:true,checks:monthly.data?.rows,staff:monthly.data?.staff,todayOptions:options,filters:{department:dept,from:month,to:day}}} query={'module=reports&from='+month+'&to='+day+'&department='+encodeURIComponent(dept)} change={()=>{}}/>
}</div>}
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
