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
const colors=['#2563eb','#16a34a','#3984ef','#64748b','#0d7984','#b85c07','#dc2626','#ab4209','#7c3aed']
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
 const [period,range]=useState('Tháng này'),[dept,unit]=useState(''),[selection,employee]=useState(''),[status,filter]=useState(''),[bucket,pick]=useState(''),[view,tab]=useState('Danh sách'),[extra,choose]=useState('Hôm nay'),[detail,inspect]=useState(''),[segment,segmentBy]=useState(''),[custom,dates]=useState([monday,shift(monday,6)])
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
 const reminders=can("reminders")?own.filter(x=>x.kind==='reminder'&&!ended(x)&&!x.daily_done_today&&(!date(x.due)||date(x.due)<=day||!!date(x.deadline)&&date(x.deadline)<=shift(day,3)||!x.daily&&date(x.due)<=shift(day,3))):[]
 const tasks=all.filter(x=>can('tasks')&&x.kind==='task'&&!/^hủy$/i.test(x.status))
 const units=[...new Set([...tasks.map(x=>x.dept),...members.map(s=>s.department),...managed].filter(Boolean))]
 const memberIds=new Map(Object.entries(feed.codes||{}).map(([id,code])=>[code,id]))
 const roster=[...new Set([...tasks.filter(x=>!dept||x.dept===dept).flatMap(x=>x.performers||[]),...members.filter(m=>!dept||m.department===dept).map(m=>memberIds.get(m.id)).filter((v):v is string=>!!v)])].filter(id=>id!==who)
 const liveTasks=tasks.filter(x=>(!dept||x.dept===dept)&&(!person||assigned(x,person)))
 const pool=liveTasks
 const [mode,setMode]=useState('Giao việc')
 const analysisRef=useRef<HTMLDivElement>(null)
 const scope=pool.filter(x=>!invalid&&(!from||due(x)>=from&&due(x)<=to))
 const late=(x:Item)=>!!due(x)&&due(x)<day&&!ended(x)

 const sets:Record<string,Item[]>={'Tổng công việc':scope,'Hôm nay':liveTasks.filter(x=>due(x)===day&&!ended(x)),'Sắp đến hạn':liveTasks.filter(x=>!ended(x)&&due(x)>day&&due(x)<=shift(day,3)),'Quá hạn':liveTasks.filter(late),'Ưu tiên':liveTasks.filter(x=>high(x)&&!ended(x)),'Nhắc việc':reminders,'Chưa đặt hạn':liveTasks.filter(x=>!due(x)&&!ended(x)),'Mới giao':liveTasks.filter(x=>date(x.assigned)>=shift(day,-6)&&date(x.assigned)<=day).sort((a,b)=>date(b.assigned).localeCompare(date(a.assigned)))}
 for(const k of groups.slice(1,4))sets[k]=scope.filter(x=>phase(x)===k)
 sets['Chờ phê duyệt']=liveTasks.filter(x=>x.waiting&&!ended(x)&&(review||assigned(x,who)))
 const myToday=liveTasks.filter(x=>!ended(x)&&(late(x)||due(x)===day||date(x.assigned)===day||(!!date(x.start||x.assigned)&&date(x.start||x.assigned)<=day&&due(x)>=day))).sort((a,b)=>Number(late(b))-Number(late(a))||Number(high(b))-Number(high(a))||(due(a)||'9999').localeCompare(due(b)||'9999'))
 sets['Việc cần làm']=myToday
 sets['Quá hạn trong kỳ']=scope.filter(late)
 const chosen=sets[bucket]||[]
 const listing=useRef<HTMLDivElement>(null)
 const reveal=()=>requestAnimationFrame(()=>listing.current?.scrollIntoView({block:'start'}))
 const phases=groups.slice(1,4).map((name,i)=>({name,value:sets[name].length,color:colors[i+1]}))
 const [axis,chart]=useState('Ngày')
 const dimension=(x:Item)=>axis==='Tổ'?x.dept||'Chưa gắn tổ':due(x)||'Chưa đặt hạn'
 const metrics=new Map<string,{label:string;done:number;pending:number}>()
 for(const x of scope){const label=dimension(x),v=metrics.get(label)||{label,done:0,pending:0};v[ended(x)?'done':'pending']++;metrics.set(label,v)}
 const bars=[...metrics.values()].sort((a,b)=>a.label.localeCompare(b.label))
 const select=(key:string)=>{filter('');pick(key);segmentBy('');tab('Danh sách');inspect('')}
 const visible=useMemo(()=>chosen.filter(x=>!status||phase(x)===status).filter(x=>!segment||dimension(x)===segment).sort((a,b)=>bucket==='Mới giao'?0:(due(a)||'9999').localeCompare(due(b)||'9999')),[chosen,segment,axis,bucket,status])
 const open=(id:string)=>sample?inspect(sample.find(x=>x.id===id)?.title||''):feed.open(id)
 const scope115=(key:string)=>!dept&&role==='deputy'&&rights?.[key]?.view==='team'&&managed.length>1?[...new Set(managed)]:[dept]
 const monthly=useQuery({queryKey:[who,'month-checks',month,day,dept],enabled:!sample&&can('checklists')&&can('checklists','history'),queryFn:async({signal})=>{
  const data=await scoped115('checklists',scope115('checklists'),{checklistMode:'headers',from:month,to:day},signal)
  return {...data,rows:data.rows.filter(r=>date(r.date)>=month&&date(r.date)<=day)}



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
   timer=window.setTimeout(()=>{timer=0;if(document.hidden)return;if(options.meetings)void refreshMeetings();if(monthly.isEnabled)void refreshDaily()},5000)
  }
  window.addEventListener('ksnk-live',sync);document.addEventListener('visibilitychange',sync)
  return()=>{clearTimeout(timer);window.removeEventListener('ksnk-live',sync);document.removeEventListener('visibilitychange',sync)}
 },[who,sample,team,options.meetings,refreshMeetings,refreshDaily,monthly.isEnabled])



 const moduleKey=extra==='KPI'?'kpi':'plans'
 const weekEnd=shift(monday,6)
 const planQuery=useQuery({queryKey:[who,'focus-plans',day,dept],enabled:!sample&&can('plans'),queryFn:async({signal})=>{
  return (await scoped115('plans',scope115('plans'),{dashboard:'1',from:monday<month?monday:month,to:weekEnd>endMonth?weekEnd:endMonth},signal)).rows




 }})
 const planRows=planQuery.data?.filter(r=>(!dept||r.department===dept)&&(!person||(!team&&rights?.plans?.view==='self')||!!feed.names[person]&&String(r.owner||'').split(/[,;|\n]/).some(v=>v.trim().toLocaleLowerCase('vi')===feed.names[person].trim().toLocaleLowerCase('vi'))))
 const overlaps115=(r:Row115,a:string,b:string)=>(!date(r.toDate||r.fromDate)||date(r.toDate||r.fromDate)>=a)&&(!date(r.fromDate)||date(r.fromDate)<=b)
 const currentPlans=planRows?.filter(r=>r.type==='TUẦN'?overlaps115(r,monday,weekEnd):r.type==='THÁNG'&&overlaps115(r,month,endMonth))
 const secondary=useQuery({queryKey:[who,extra,day,dept],enabled:(extra==='Lịch họp'||extra==='KPI')&&!sample&&(extra==='Lịch họp'||can(moduleKey)),queryFn:async({signal})=>{
  const week=extra==='Tuần',meeting=extra==='Lịch họp'
  if(extra==='KPI')return (await scoped115('kpi',scope115('kpi'),{dashboard:'1',from:month,to:endMonth},signal)).rows
  const f=extra==='Hôm nay'?day:week?monday:month,t=extra==='Hôm nay'?day:week?shift(monday,6):endMonth
  const r=await fetch(meeting?'/api/resources':'/api/modules?module=' +moduleKey+'&dashboard=1&department='+encodeURIComponent(dept)+'&from='+f+'&to='+t+(moduleKey!=='plans'||extra==='Hôm nay'?'':'&type='+encodeURIComponent(week?'TUẦN':'THÁNG')),meeting?{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'upcoming',who})}:{signal,cache:'no-store'})
  if(!r.ok)throw Error('Không lấy được dữ liệu trong quyền hiện tại.')
  const d=await r.json()

  return (meeting?d:d.rows) as Record<string,string>[]
 }})
 const usePlans=extra==='Hôm nay'||extra==='Tuần'||extra==='Tháng'
 const query=usePlans?planQuery:secondary
 const result=usePlans?(currentPlans||[]).filter(r=>extra==='Hôm nay'?overlaps115(r,day,day):r.type===extra.toUpperCase()):(secondary.data||[]).filter(r=>extra==='Lịch họp'||((!dept||r.department===dept)&&(!person||!!feed.codes[person]&&r.staffId===feed.codes[person])))
 const personal=person?result.find(x=>feed.codes[person]&&x.staffId===feed.codes[person]):undefined 
 const showQuality=!sample
 const reportEnd=to&&to<day?to:day
 const localPeriod=!!from&&from>=month
 const other=useQuery({queryKey:[who,'quality-period',dept,from,reportEnd],enabled:!sample&&!invalid&&!localPeriod&&can('checklists')&&can('checklists','history'),gcTime:60000,queryFn:async({signal})=>{
  return (await scoped115('checklists',scope115('checklists'),{checklistMode:'headers',from,to:reportEnd},signal)).rows



 }})
 const violations=useQuery({queryKey:[who,'open-violations',day,dept],enabled:showQuality&&can('violations'),queryFn:async({signal})=>{
  return (await scoped115('violations',scope115('violations'),{dashboard:'1',to:day},signal)).rows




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
 const memberNames=new Map(members.map(m=>[m.id,m.name]))
 const issues=violations.data?.filter(matches).map((r):Row115=>({...r,person:memberNames.get(r.staffId)||r.person||''}))
 const outstanding=issues?.filter(r=>['Chưa xử lý','Đang xử lý'].includes(r.status))
 const sum=(key:string)=>checks?.reduce((v,r)=>v+(Number(r[key])||0),0)||0
 const canCheck=can('checklists')&&can('checklists','history')
 const compareTeams=whole&&!dept&&rights?.tasks?.view!=='team'||role==='deputy'&&!dept&&managed.length>1
 const compare=team&&!person?(compareTeams?units.filter((x):x is string=>!!x).map(u=>({name:u,match:(x:Item)=>x.dept===u,show:()=>{unit(u);employee('');select('')}})):
 [...new Set([...roster,...(liveTasks.some(x=>assigned(x,who))||members.some(m=>(!dept||m.department===dept)&&m.id===feed.codes?.[who])?[who]:[])])].map(id=>({name:feed.names[id]||'Nhân viên',match:(x:Item)=>!!assigned(x,id),show:()=>{employee(id);select('')}}))):[]
 const actions=review?['Quá hạn','Chờ phê duyệt','Hôm nay','Sắp đến hạn','Ưu tiên']:['Quá hạn','Hôm nay','Sắp đến hạn','Ưu tiên','Chờ phê duyệt']
 const label=(g:string)=>g==='Quá hạn'?'Quá hạn mọi kỳ':g==='Hôm nay'?'Đến hạn hôm nay':g==='Sắp đến hạn'?'Hạn trong 3 ngày tới':g==='Chờ phê duyệt'&&!review?'Việc của tôi chờ duyệt':g==='Nhắc việc'?'Nhắc việc của tôi':g
 const tile=(g:string)=><button key={g} style={{'--accent':g==='Quá hạn trong kỳ'?(sets[g].length?'#c03339':'#53758a'):colors[groups.indexOf(g)]||'#1563be'} as React.CSSProperties} aria-pressed={bucket===g} onClick={()=>{select(g);reveal()}}><span>{label(g)}</span><b>{sets[g].length}</b><ArrowUpRight size={15}/></button>

 const inReport=(r:Row115)=>!!date(r.date)&&date(r.date)>=from&&date(r.date)<=reportEnd
 const reportChecks=(localPeriod?checks:other.data?.filter(matches))?.filter(inReport)
 const reportIssues=issues?.filter(inReport)
 const reportLabel=from>day?'Kỳ chưa bắt đầu':(from?fmt(from)+' – ':'Đến ')+fmt(reportEnd)
 const names115=person?[]:dept?[dept]:rights?.checklists?.view==='hospital'&&canCheck?(monthly.data?.names||[]):managed
 const busy115=canCheck&&!reportChecks||can('violations')&&!reportIssues
 const error115=canCheck&&(localPeriod?monthly.isError:other.isError)||can('violations')&&violations.isError
 const quality=(showQuality&&(canCheck||can('violations'))&&<section className="hub-panel daily115 flowQuality">
 <div className="hub-line"><h3>Giám sát và vi phạm chuyên môn</h3><small>{invalid?'Kỳ chưa hợp lệ':reportLabel} · {person?'Theo người được đánh giá':dept||scopeName}</small></div>
 {!linked?<p>Chưa liên kết mã nhân viên để đối chiếu số liệu.</p>:<>
 {invalid?<p>Vui lòng chọn lại ngày báo cáo.</p>:error115?<p role="alert">Chưa tải được dữ liệu trong kỳ. <button onClick={()=>{if(canCheck)void (localPeriod?monthly:other).refetch();if(can('violations'))void violations.refetch()}}>Thử lại</button></p>:busy115?<p>Đang tải số liệu theo tổ…</p>:<>
 <Quick115 goals={canCheck&&checks&&!person&&['hospital','team'].includes(rights?.checklists?.history||'')?<Goals115 scopes={scope115('checklists')} forms={monthly.data?.forms||[]} rows={checks} day={day} dept={dept} personal={false} initialCycle="Tháng"/>:null} backlog={outstanding||[]} key={reportLabel+dept+person} rows={reportChecks||[]} issues={reportIssues||[]} showChecks={canCheck} showIssues={can('violations')}/>
 <QualityBars115 key={reportLabel+dept+person} rows={reportChecks||[]} issues={reportIssues||[]} names={names115} period={reportLabel} showChecks={canCheck} showIssues={can('violations')}/>
 </>}
 {options.alerts&&<details className="extra115"><summary>Chỉ tiêu phiếu và thống kê bổ sung · Tháng hiện tại · {fmt(month)} – {fmt(day)}</summary>
 <div className="flowMetrics">
 {canCheck&&<><button onClick={()=>setAnalysis(analysis==='checks'?'':'checks')}>Phiếu giám sát · tháng<b>{checks?.length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='today'?'':'today')}>Phiếu hôm nay<b>{checks?.filter(r=>date(r.date)===day).length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='checks'?'':'checks')}>Tỷ lệ tiêu chí đạt<b>{sum('applied')?(sum('pass')*100/sum('applied')).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='faults'?'':'faults')}>Tiêu chí chưa đạt<b>{checks?sum('fail'):'—'}</b></button></>}
 {can('violations')&&<><button onClick={()=>setAnalysis(analysis==='issues'?'':'issues')}>Vi phạm tháng này<b>{issues?.filter(r=>date(r.date)>=month&&date(r.date)<=day).length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='open'?'':'open')}>Còn tồn mọi kỳ<b>{outstanding?.length??'—'}</b></button></>}
 </div>
 {monthly.isError&&<p role="alert">{monthly.error.message}</p>}{violations.isError&&<p role="alert">{violations.error.message}</p>}
 {canCheck&&checks&&analysis==='faults'&&<Records115 items={checks.filter(r=>Number(r.fail)>0)} checks/>}
 {canCheck&&checks&&['checks','today'].includes(analysis)&&(!person&&['hospital','team'].includes(rights?.checklists?.history||'')?<Goals115 scopes={scope115('checklists')} key={analysis+dept+who} forms={monthly.data?.forms||[]} rows={checks} day={day} dept={dept} personal={false} initialCycle={analysis==='today'?'Ngày':'Tháng'}/>:<MonthlyBreakdown key={analysis+dept+person} period={analysis==='today'?'Hôm nay':'Tháng này'} kind="Giám sát" rows={analysis==='today'?checks.filter(r=>date(r.date)===day):checks}/>)}
 {can('violations')&&issues&&['issues','open'].includes(analysis)&&<><Records115 checks={false} key={analysis} items={analysis==='open'?outstanding||[]:issues.filter(r=>date(r.date)>=month&&date(r.date)<=day)}/><MonthlyBreakdown key={analysis+dept+person} period={analysis==='open'?'Tồn mọi kỳ':'Tháng này'} kind="Vi phạm" rows={analysis==='open'?outstanding||[]:issues.filter(r=>date(r.date)>=month&&date(r.date)<=day)}/></>}
 </details>}
 </>}
 <div className="hub-tools">{canCheck&&<button onClick={()=>onOpen('checklists')}>Bảng kiểm giám sát ↗</button>}{can('violations')&&<button onClick={()=>onOpen('violations')}>Lỗi đột xuất / Vi phạm ↗</button>}{analysis&&<button onClick={()=>setAnalysis('')}>Thu gọn</button>}</div>
 </section>)
 if(!sample&&access.isError)return <p role="alert">{access.error.message} <button onClick={()=>access.refetch()}>Thử lại</button></p>
 if(!sample&&(feed.error||!feed.ready||access.isPending))return <p role="status">{feed.error||'Đang tải công việc…'}</p>
 return <motion.section className="nk-hub nk-board" initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.16}}>
 <style>{`
.nk-board .vgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:12px;margin:14px 0}
.nk-board .vrow{display:grid!important;width:100%;box-sizing:border-box;gap:8px;border-radius:14px!important;border:1px solid #91aaca55!important;background:#649af509!important;padding:15px!important;text-align:left;color:inherit!important;font-size:14px;white-space:normal!important}
.nk-board .vline{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:6px;overflow-wrap:anywhere}
.nk-board .vline b{font-size:19px;font-variant-numeric:tabular-nums}
.nk-board .vtrack{display:flex;background:#dbe3ef;border-radius:10px;height:10px;overflow:hidden}
.nk-board .vtrack i{display:block;height:100%}
.nk-board .flowQuality summary{cursor:pointer;list-style:none;margin-top:10px}
.nk-hub.nk-board .hub-cards.workSix{grid-template-columns:repeat(6,minmax(0,1fr))!important}
@container(max-width:1040px){.nk-hub.nk-board .hub-cards.workSix{grid-template-columns:repeat(3,minmax(0,1fr))!important}}
@container(max-width:620px){.nk-hub.nk-board .hub-cards.workSix{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
.nk-board .flowQuality details[open]>summary .vrow,.nk-board .vrow:hover{background:#4286f51a!important}
.nk-board .flowMetrics button{background:#2573ed12!important;border-left:4px solid #2573ed!important}
.nk-board .flowMetrics button:nth-child(3){background:#12976a12!important;border-left-color:#12976a!important}
.nk-board .flowMetrics button:nth-child(even):not(:nth-child(2)){background:#ed435412!important;border-left-color:#d33446!important}
`}</style><div className="hub-line today-hero"><div><small>{roleName} · {fmt(day)}</small><h2>{person===who?'Tổng quan · '+(feed.names[who]||'Cá nhân'):person?'Tổng quan · '+(feed.names[person]||'Nhân viên'):dept?'Tổng quan · '+dept:'Tổng quan · '+scopeName}</h2></div>
 <Button variant="outline" size="icon" aria-label="Đổi chế độ sáng tối" onClick={()=>{localStorage.setItem('nk.mode',dark?'light':'dark');theme(!dark)}}>{dark?<Sun size={18}/>:<Moon size={18}/>}</Button></div>
<div className="hub-tools">
 {team&&<select aria-label="Tổ chuyên môn" value={dept} onChange={e=>{unit(e.target.value);employee('');select('')}}><option value="">Tất cả tổ được xem</option>{units.map(k=><option key={k}>{k}</option>)}</select>}
 <select aria-label="Người thực hiện" value={person} onChange={e=>{employee(e.target.value);if(e.target.value===who)unit('');select('')}}><option value={who}>Cá nhân tôi</option>{team&&<option value="">{dept?'Toàn tổ':scopeName}</option>}{team&&roster.map(id=><option key={id} value={id}>{feed.names[id]||'Nhân viên'}</option>)}</select>
 {!sample&&<TodayOptions/>}
</div>
<div className="hub-line"><h3>Kỳ báo cáo</h3>
 <div className="hub-tools">
 <select aria-label="Thời gian" value={period} onChange={e=>{range(e.target.value);setAnalysis('');select('')}}>{['Hôm nay','Tuần này','Tháng này','Khoảng ngày','Tất cả'].map(k=><option key={k}>{k}</option>)}</select>
 {period==='Khoảng ngày'&&custom.map((v,i)=><input type="date" aria-label={i?'Đến ngày':'Từ ngày'} key={i} value={v} onChange={e=>{dates(custom.map((a,j)=>j===i?e.target.value:a));select('')}}/>)}

</div></div>
{!invalid&&<div className="hub-cards workSix">{groups.slice(0,4).map(tile)}{tile('Quá hạn trong kỳ')}<button style={{'--accent':scope.length&&phases[0].value===scope.length?'#09845e':scope.some(late)?'#bb4927':'#1066bf'} as React.CSSProperties} onClick={()=>{select(groups[0]);reveal()}}><span>Tiến độ</span><b>{scope.length?(100*phases[0].value/scope.length).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'}</b></button></div>}
{!sample&&<Focus115 key={who+dept+person} day={day} plans={currentPlans} reminders={reminders} stats={reminderProgress115(own,day,invalid?'9999-12-31':from,to)} reportPeriod={invalid?'Kỳ chưa hợp lệ':from?fmt(from)+' – '+fmt(to):'Tất cả thời gian'} canRemind={can('reminders')} canPlan={can('plans')} scope={person?feed.names[person]||'cá nhân':dept||scopeName} failed={planQuery.isError} retry={()=>void planQuery.refetch()} open={open} viewReminders={()=>onOpen('reminders')} go={()=>onOpen('plans')}/>}
{can('reminders')&&<div className="hub-tools"><button onClick={()=>{setMode('Nhắc việc');requestAnimationFrame(()=>analysisRef.current?.scrollIntoView({block:'start'}))}}>Theo dõi nhắc việc ↓</button></div>}
<div className="hub-line"><h3>Việc cần xử lý · {fmt(day)}</h3><small>Mọi kỳ · Các nhóm có thể trùng nhau</small></div>
<div className="hub-tools">{actions.map(k=><button key={k} aria-pressed={bucket===k} onClick={()=>{select(k);reveal()}}>{label(k)} <b style={{color:k==='Quá hạn'&&sets[k].length&&bucket!==k?'#c33339':undefined}}>{sets[k].length}</b></button>)}</div>









 <div className="hub-tools">{['Chưa đặt hạn','Mới giao'].map(g=><button key={g} aria-pressed={bucket===g} onClick={()=>{select(g);reveal()}}>{g==='Mới giao'?'Mới giao · 7 ngày':g==='Nhắc việc'?'Nhắc việc của tôi đến hôm nay':g} <b>{sets[g].length}</b></button>)}</div>

{bucket&&<>
 <div className="hub-panel" ref={listing} style={{scrollMarginTop:90}}><div className="hub-line"><h3><ListChecks size={18}/> {label(bucket)} · {visible.length}</h3><button className="flowClose" onClick={()=>select('')}>Đóng ×</button>
 <div className="hub-tools">{bucket===groups[0]&&<> <select aria-label="Trạng thái" value={status} onChange={e=>{filter(e.target.value)}}><option value="">Mọi trạng thái</option>{groups.slice(1,4).map(k=><option key={k}>{k}</option>)}</select></>}{['Danh sách','Bảng','Kanban','Lịch','Tiến độ'].map(k=><button key={k} aria-pressed={view===k} onClick={()=>tab(k)}>{k}</button>)}</div></div>
 {segment&&<button onClick={()=>segmentBy('')}>{segment} ×</button>}
 {detail&&<p role="status">Mẫu · {detail}</p>}
 {!visible.length?<p>Không có công việc trong nhóm này.</p>:view==='Lịch'?<><Calendar start={due(visible.find(x=>due(x))||visible[0])||day} events={visible.filter(due).map(x=>({id:x.id,title:x.title,date:due(x)}))} open={open}/><p>{visible.filter(x=>!due(x)).length} việc chưa đặt hạn</p></>:view==='Kanban'||view==='Tiến độ'?<div className={view==='Kanban'?'hub-board':'hub-progress'}>{groups.slice(1,4).map(g=>{const items=visible.filter(x=>phase(x)===g);return <div key={g}><strong>{g} · {items.length}</strong><progress value={items.length} max={visible.length}/>{items.map(x=><button key={x.id} onClick={()=>open(x.id)}>{x.title}<small>{fmt(due(x))}</small></button>)}</div>})}</div>:<TaskRows key={bucket+view+segment+period+dept+person+status+from+to} rows={visible} open={open} grid={view==='Bảng'}/>}
 </div>
</>}
 {!sample&&(options.work||options.meetings)&&<div className="personal115">
 {options.work&&<section><h3>{person===who?'Việc của tôi hôm nay':person?'Việc hôm nay · '+feed.names[person]:'Việc hôm nay · '+(dept||scopeName)} <b>{myToday.length}</b></h3>
 <small>Quá hạn, đến hạn, mới giao hoặc đang thực hiện trong ngày</small>
 {myToday.slice(0,5).map(x=><button key={x.id} onClick={()=>open(x.id)}><span>{x.title}<small>{[team&&!person?x.dept:'',team&&!person?x.performers?.map(id=>feed.names[id]).filter(Boolean).join(', '):'',fmt(due(x))].filter(Boolean).join(' · ')}</small></span><em data-done={ended(x)}>{x.status||'Mới'}</em></button>)}
 {myToday.length>5&&<button onClick={()=>{select('Việc cần làm');reveal()}}>Xem tất cả {myToday.length} việc →</button>}{!myToday.length&&<p>Chưa có việc hôm nay.</p>}</section>}
 {options.meetings&&<section><h3>Họp hôm nay <b>{meetings.data?.length??'—'}</b></h3><small>{fmt(day)} · Giờ Việt Nam</small>
 {meetings.isError?<p>Chưa tải được lịch họp.</p>:meetings.isPending?<p>Đang tải lịch họp…</p>:!meetings.data.length?<p>Không có cuộc họp hôm nay.</p>:meetings.data.slice(0,5).map((m,i)=><a href="/ngoai-khoa?work=meeting" key={i}><time>{new Date(m.starts).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'})}</time>{m.title}</a>)}
 <a href="/ngoai-khoa?work=meeting">Mở lịch họp →</a></section>}</div>}






<div ref={analysisRef} style={{scrollMarginTop:90}} className="hub-line"><h3>Tiến độ công việc</h3><div className="hub-tools">{['Giao việc','Nhắc việc','Kế hoạch'].filter(k=>k==='Giao việc'||can(k==='Nhắc việc'?'reminders':'plans')).map(k=><button key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>{k}</button>)}</div></div>
{mode==='Nhắc việc'&&can('reminders')?<Tracker115 key={JSON.stringify([who,day,from,to,invalid])} rows={all} who={who} names={feed.names} day={day} from={from} to={to} invalid={!!invalid} open={open} more={()=>onOpen('reminders')}/>:mode==='Kế hoạch'&&can('plans')?<section className="hub-panel"><h3>Kế hoạch tuần và tháng hiện tại</h3>{planQuery.isError?<button onClick={()=>void planQuery.refetch()}>Chưa tải được · Thử lại</button>:!currentPlans?<p>Đang tải…</p>:['TUẦN','THÁNG'].map(k=>{
 const items=currentPlans.filter(r=>r.type===k&&!/^hủy$/i.test(r.status)),pending=items.filter(r=>!isWorkEnded(r.status||''))
 return <details key={k}><summary style={{cursor:'pointer'}}><Meter115 label={k==='TUẦN'?'Tuần này':'Tháng này'} n={items.length-pending.length} total={items.length} doing={pending.filter(r=>/đang/i.test(r.status)).length} late={pending.filter(r=>!!date(r.toDate)&&date(r.toDate)<day).length}/></summary>{items.map((r,i)=><p key={i}>{r.content} · {r.owner} · {fmt(date(r.toDate))} · {r.status}</p>)}</details>})}<button onClick={()=>onOpen('plans')}>Mở kế hoạch ↗</button></section>:<>
 <small>{invalid?'Vui lòng chọn lại khoảng ngày.':from?'Theo hạn hoàn thành từ '+fmt(from)+' đến '+fmt(to):'Toàn bộ thời gian, gồm việc chưa đặt hạn'}</small>
{!invalid&&<>
 <div className="insights-grid">
 <section className="hub-panel">
  <h3><ChartColumn size={18}/> Cơ cấu công việc</h3>
  <div className="status-ring">
   {scope.length?<><ResponsiveContainer width="100%" height={164}><PieChart>
    <Pie data={phases} dataKey="value" nameKey="name" innerRadius={55} outerRadius={75} startAngle={90} endAngle={-270} strokeWidth={2} isAnimationActive={false} onClick={(_,i)=>{select(phases[i].name);reveal()}}>
     {phases.map(p=><Cell key={p.name} fill={p.color} cursor="pointer"/>)}
    </Pie></PieChart></ResponsiveContainer><div><b>{(100*phases[0].value/scope.length).toLocaleString('vi-VN',{maximumFractionDigits:1})}%</b>hoàn thành</div></>:<p>Chưa có dữ liệu trong kỳ.</p>}
  </div>
  {phases.map(p=><button className="phase-row" key={p.name} onClick={()=>{select(p.name);reveal()}}><i style={{background:p.color}}/>{p.name}<b>{p.value}</b></button>)}
 </section>
  <div className="hub-panel"><div className="hub-line"><h3><ChartColumn size={18}/> Kết quả theo hạn giao</h3><div className="hub-tools">{(team?['Ngày','Tổ']:['Ngày']).map(k=><button key={k} aria-pressed={axis===k} onClick={()=>{chart(k);segmentBy('')}}>{k}</button>)}</div></div>
 <p><span className="bar-key">Còn lại</span> · <span className="bar-key done">Hoàn thành</span> {sets['Hoàn thành'].length}/{scope.length} · {scope.length?percent115(sets['Hoàn thành'].length,scope.length):'—'}</p>
 {!bars.length&&<p>Không có công việc trong bộ lọc.</p>}{bars.length>0&&<div style={{overflowX:'auto'}}><div style={{minWidth:Math.max(260,bars.length*70)}}><ResponsiveContainer width="100%" height={185}><BarChart maxBarSize={68} data={bars} onClick={e=>{if(e.activeLabel){select(groups[0]);segmentBy(String(e.activeLabel));reveal()}}}><XAxis dataKey="label" tickFormatter={k=>date(k)?fmt(k).slice(0,5):k} fontSize={11}/><YAxis width={30} allowDecimals={false}/><Tooltip/><Bar name="Hoàn thành" dataKey="done" stackId="n" fill="#16a34a"/><Bar name="Còn lại" dataKey="pending" stackId="n" fill="#2563eb" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></div>}
 <details><summary>Chi tiết theo {axis.toLowerCase()}</summary>{bars.map(v=><button key={v.label} onClick={()=>{select(groups[0]);segmentBy(v.label);reveal()}}>{v.label} · {v.done}/{v.pending+v.done}</button>)}</details>
 </div>
</div>
{compare.length>0&&<section className="hub-panel"><h3>{compareTeams?'Tiến độ theo bộ phận':'Tiến độ theo nhân viên'}</h3><div className="daily115-counts"><span>Tổng công việc <b>{scope.length}</b></span><span style={{background:'#e5f6ef',color:'#127651'}}>Hoàn thành <b>{phases[0].value}</b></span><span>Quá hạn hiện tại <b>{sets['Quá hạn'].length}</b></span></div>
<div className="vgrid" style={{gridTemplateColumns:'1fr'}}>{[...compare].sort((a,b)=>sets['Quá hạn'].filter(b.match).length-sets['Quá hạn'].filter(a.match).length).map((g,i)=>{const rows=scope.filter(g.match);return <Meter115 key={i} label={String(g.name).replace(/^BVNK115\s*\|\s*KSNK\s*[-–]\s*/i,'')+' ↗'} n={rows.filter(ended).length} total={rows.length} doing={rows.filter(x=>phase(x)===groups[2]).length} late={sets['Quá hạn'].filter(g.match).length} click={()=>{g.show();select(groups[0]);reveal()}}/>})}</div><small>Thanh biểu thị tỷ lệ hoàn thành trong kỳ. </small>
<small>Quá hạn tính đến hôm nay, gồm cả kỳ trước.{!compareTeams?' Việc chung được ghi nhận cho từng người tham gia.':''}</small></section>}
</>}</>}
{quality}

 {!sample&&<div className="hub-panel"><h3><CalendarDays size={18}/> Kế hoạch, lịch họp và KPI</h3><div className="hub-tools">{['Hôm nay','Tuần','Tháng','Lịch họp','KPI'].filter(k=>k==='Lịch họp'||can(k==='Giám sát'?'checklists':k==='Vi phạm'?'violations':k==='KPI'?'kpi':'plans')).map(k=><button key={k} aria-pressed={extra===k} onClick={()=>choose(extra===k?'':k)}>{k==='Hôm nay'?'Kế hoạch hôm nay':['KPI','Vi phạm','Giám sát'].includes(k)?k+' tháng':k==='Lịch họp'?'Lịch họp · 48 giờ':'Kế hoạch '+k.toLowerCase()}</button>)}</div>
{extra==='Hôm nay'&&<>
 <details open><summary>Kế hoạch tuần và tháng áp dụng hôm nay · {query.data?result.length:'—'}</summary>
 {!can('plans')?<p>Chưa có quyền xem kế hoạch.</p>:query.isPending?<p>Đang tải kế hoạch…</p>:query.isError?<p>{query.error.message}</p>:!result.length?<p>Không có kế hoạch trong ngày.</p>:result.map((r,i)=><p key={i}><b>{r.content}</b> · {r.owner} · {r.status} · {fmt(r.toDate)}</p>)}</details></>}
 {extra&&extra!=='Hôm nay'&&(query.isPending?<p>Đang tải…</p>:query.isError?<p role="alert">{query.error.message}</p>:<>
 {extra==='Lịch họp'?<a href="/ngoai-khoa?work=meeting">Mở lịch họp · {result.length} cuộc sắp tới</a>:<button onClick={()=>onOpen(moduleKey)}>{extra==='KPI'?(personal?(feed.names[person]||'Cá nhân')+' · '+personal.total+' điểm · '+personal.ranking:'KPI trong phạm vi được xem'):'Hoàn thành '+result.filter(x=>isWorkEnded(x.status||'')).length+'/'+result.length} ↗</button>}
 {moduleKey==='plans'&&extra!=='Lịch họp'&&<Meter115 label={'Kế hoạch '+extra.toLowerCase()} n={result.filter(x=>isWorkEnded(x.status||'')).length} total={result.length} doing={result.filter(x=>!isWorkEnded(x.status||'')&&/đang/i.test(x.status)).length} late={result.filter(x=>!isWorkEnded(x.status||'')&&!!date(x.toDate)&&date(x.toDate)<day).length}/>}{moduleKey!=='plans'?<KpiOverview115 rows={result}/>:result.map((r,i)=><p key={i}>{extra==='Lịch họp'?new Date(r.starts).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+' · '+r.title:r.content+' · '+r.status}</p>)}</>)}</div>}

 {!sample&&<HomeWorkInbox/>}
 {!sample&&team&&can('reports')&&<Lazy115><DynamicPanel key={who+'-'+day+'-'+dept} data={{homeOnly:true,checks:monthly.data?.rows,staff:monthly.data?.staff,todayOptions:options,filters:{department:dept,from:month,to:day}}} query={'module=reports&from='+month+'&to='+day+'&department='+encodeURIComponent(dept)} change={()=>{}}/></Lazy115>}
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

type Row115=Record<string,string>
function bounds115(day:string,cycle:string){
 const d=new Date(day),m=d.getUTCMonth(),y=d.getUTCFullYear()
 if(cycle==='Ngày')return [day,day]
 if(cycle==='Tuần'){const start=shift(day,-((d.getUTCDay()+6)%7));return [start,shift(start,6)]}
 const size=cycle==='Năm'?12:cycle==='Quý'?3:1,start=m-m%size
 return [iso(new Date(Date.UTC(y,start,1))),iso(new Date(Date.UTC(y,start+size,0)))]
}
function Meter115({label,n,total,late,doing,click,compare=false}:{label:string;n:number;total:number;late?:number;doing?:number;click?:()=>void;compare?:boolean}){
 const p=total?100*n/total:0,work=doing!==undefined
 const ink=!total?'#64748b':work?(late?'#c43443':p===100?'#088459':'#2266ce'):p>100?'#06735b':p===100?'#15803d':p>=90?'#2563eb':p>=80?'#b56806':'#bf3542'
 const max=Math.max(1,total,compare?n:0)
 const body=<><span className="vline"><strong>{label}</strong><b style={{color:ink}}>{total?p.toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':work?'—':'Chưa thiết lập'}</b></span>
 <span className="vline"><span>{n}{total?' / '+total:''} {work?'việc hoàn thành':'phiếu'}</span>{work?<span style={{color:late?'#c43443':undefined}}>{late} quá hạn</span>:total>0&&<span>{n>total?'Vượt '+(n-total):n===total?'Đạt chỉ tiêu':'Còn thiếu '+(total-n)}</span>}</span>
 {compare&&total>0&&<span className="vtrack"><i style={{width:100*total/max+'%',background:'#889ab0'}}/></span>}
 {!!total&&<span className="vtrack"><i style={{width:Math.min(100,n*100/max)+'%',background:ink}}/></span>}
 {work&&<small><span style={{color:'#119568'}}>Hoàn thành {n}</span> · <span style={{color:'#3984ef'}}>Đang làm {doing}</span> · Chưa làm {total-n-doing}</small>}</>
 return click?<button type="button" className="vrow" onClick={click}>{body}</button>:<div className="vrow">{body}</div>
}
function Goals115({scopes,forms,rows,day,dept,personal,initialCycle}:{scopes:string[];forms:Row115[];rows:Row115[];day:string;dept:string;personal:boolean;initialCycle:string}){
 const [cycle,set]=useState(initialCycle),[compare,toggle]=useState(false)
 const [start,end]=bounds115(day,cycle)
 const more=useQuery({queryKey:['goal115',day,dept,cycle],enabled:start<day.slice(0,7)+'-01',gcTime:0,queryFn:async({signal})=>{
 return (await scoped115('checklists',scopes,{checklistMode:'headers',from:start,to:day},signal)).rows



 }})
 const source=more.isEnabled?more.data:rows
 if(!source)return <p>{more.isError?'Không tải được phiếu. ':'Đang tải…'}<button onClick={()=>set('Tháng')}>Về tháng này</button></p>
 const data=source.filter(r=>(!dept||r.department===dept)&&date(r.date)>=start&&date(r.date)<=day)
 const active=forms.filter(f=>f.department&&(!dept||f.department===dept)&&!/^tạm ng|^ngừng/i.test(f.status||''))
 const names=[...new Set([...active.map(f=>f.department),...data.map(r=>r.department||'Chưa gắn tổ')])]
 const teams=names.map(name=>{
 const list=data.filter(r=>(r.department||'Chưa gắn tổ')===name)
 const goals=active.filter(f=>f.department===name&&f.cycle===cycle&&+f.quota>0&&(!f.since||f.since<=day)&&(!f.until||f.until>=start)).map(f=>({...f,code:f.code,name:f.name,quota:f.quota,n:list.filter(r=>r.formCode===f.code&&Number(r.applied)>0&&(!f.until||date(r.date)<=f.until)&&(!f.quotaOwner||String(r.supervisor||"").trim().toLowerCase()===f.quotaOwner.trim().toLowerCase())&&(!f.since||date(r.date)>=f.since)).length}))
 return {name,list,goals,n:goals.reduce((a,g)=>a+g.n,0),total:goals.reduce((a,g)=>a+Number(g.quota),0)}
 })
 const missing=teams.flatMap(t=>t.goals).reduce((a,g)=>a+Math.max(0,Number(g.quota)-g.n),0)
 return <div><div className="hub-tools">{['Ngày','Tuần','Tháng','Quý','Năm'].map(x=><button key={x} aria-pressed={cycle===x} onClick={()=>set(x)}>{x}</button>)}<button aria-pressed={compare} onClick={()=>toggle(!compare)}>So sánh chỉ tiêu</button></div>
 <p>{fmt(start)} – {fmt(end)} · Đến {fmt(day)} có {data.length} phiếu</p>
 <div className="daily115-counts"><span>Chỉ tiêu <b>{teams.reduce((n,t)=>n+t.total,0)||'Chưa thiết lập'}</b></span><span style={{background:'#e5f6ef',color:'#127651'}}>Đã thực hiện theo chỉ tiêu <b>{teams.some(t=>t.total)?teams.reduce((n,t)=>n+t.n,0):'—'}</b></span><span>Còn thiếu <b>{teams.some(t=>t.total)?missing:'—'}</b></span></div>
 {compare&&<small>Thanh xám là chỉ tiêu, thanh màu là số đã thực hiện.</small>}
 {teams.map(t=><details key={t.name}><summary><Meter115 label={t.name+' · '+t.list.length+' phiếu ▾'} n={t.total?t.n:t.list.length} total={t.total} compare={compare}/></summary>
 {t.goals.map(g=><Meter115 key={g.code} label={g.name||g.code} n={g.n} total={Number(g.quota)} compare={compare}/>)}
 <small>Người thực hiện · {[...new Set(t.list.map(r=>r.supervisor).filter(Boolean))].join(' · ')||'Chưa ghi nhận'}</small>
 {t.list.length>0&&<MonthlyBreakdown kind="Giám sát" period={cycle} rows={t.list}/>}</details>)}
 <small>Tỷ lệ chỉ tính mẫu đã giao chỉ tiêu trong kỳ. Phiếu vượt của mẫu này không bù số thiếu của mẫu khác.</small></div>
}

function summarizeQuality115(rows:Row115[]){
 let passed=0,failed=0,criteria=0,applied=0
 for(const r of rows){
  const count=Number(r.applied),ok=Number(r.pass)
  if(!(count>0)||!Number.isFinite(ok)||ok<0||ok>count)continue
  criteria+=ok;applied+=count
  const cfg=r.scoring as unknown as Record<string,unknown>|undefined
  const rank=String(r.percentRank||'').trim().toUpperCase()
  const labels=cfg?[cfg.labelA,cfg.labelB,cfg.labelC].map(x=>String(x||'').trim().toUpperCase()):['A','B','C']
  const below=String(cfg?.labelBelow||'CHƯA ĐẠT').trim().toUpperCase()
  if(rank&&rank===below)failed++
  else if(rank&&labels.includes(rank))passed++
  else if(cfg&&cfg.thresholdC!=null&&Number.isFinite(Number(cfg.thresholdC))){
   if(Math.round(ok*10000/count)/100>=Number(cfg.thresholdC))passed++
   else failed++
  }else if(['KHÔNG ĐẠT','CHƯA ĐẠT'].includes(rank))failed++
 }
 const valid=passed+failed
 return {passed,failed,unknown:rows.length-valid,criteria,applied,rate:valid?100*passed/valid:null}
}
function QualityBars115({rows,issues,names,period,showChecks,showIssues}:{rows:Row115[];issues:Row115[];names:string[];period:string;showChecks:boolean;showIssues:boolean}){
 const groups=new Map<string,{name:string;checks:Row115[];errors:Row115[]}>()
 function group(value:string){
  const name=String(value||'').trim()||'Chưa gắn tổ',key=name.normalize('NFC').toLocaleLowerCase('vi')
  if(!groups.has(key))groups.set(key,{name,checks:[],errors:[]})
  return groups.get(key)!
 }
 names.filter(Boolean).forEach(group)
 if(showChecks)rows.forEach(r=>group(r.department).checks.push(r))
 if(showIssues)issues.forEach(r=>group(r.department).errors.push(r))
 const [expanded,setExpanded]=useState('')
 const pct=(v:number)=>v.toLocaleString('vi-VN',{minimumFractionDigits:1,maximumFractionDigits:1})+'%'
 return <div className="q115">
 <style>{`
.nk-board .q115{margin:14px 0;min-width:0}
.nk-board .q115 details{margin:0;padding:0;border:none;background:none}
.nk-board .q115 summary{display:grid!important;grid-template-columns:minmax(0,1fr) 76px;align-items:center;gap:12px;cursor:pointer;padding:9px 0;margin:0!important;list-style:none}
.q115 summary::-webkit-details-marker{display:none}
.q115 summary:hover{background:#679ceb0c}
.q115 .qname{font-size:15px;line-height:1.4;white-space:normal;overflow-wrap:anywhere}
.q115 .qname em{font-style:normal;font-weight:400;opacity:.72;white-space:nowrap}
.q115 .qtrack{display:block;background:#9cabbb40;border-radius:9px;margin-top:5px;height:9px;overflow:hidden}
.q115 .qtrack i{display:block;height:100%}
.q115 .qrate{text-align:right;font-size:19px;font-weight:800;font-variant-numeric:tabular-nums}
.q115 .qdetail{padding:12px;background:#78a8eb0e;border-radius:10px}
.q115 .qnote{font-size:12px;line-height:1.6;margin:8px 0}
.q115 .qalert{font-size:12px;color:#b33529;background:#fff0eb;border-radius:6px;padding:2px 6px;display:inline-block}
@media(max-width:550px){.nk-board .q115 summary{grid-template-columns:minmax(0,1fr) 64px;gap:8px}.q115 .qrate{font-size:16px}}
`}</style>
<style>{`@media(min-width:1000px){.splitQuality115{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:22px}}`}</style><div className={showIssues&&issues.length?'splitQuality115':''}><div> <h4>{showChecks?'Tỷ lệ phiếu đạt theo tổ':'Vi phạm theo tổ'}</h4>
 {!groups.size&&<p>Chưa có dữ liệu trong kỳ.</p>}
 {[...groups.values()].map(({name,checks,errors})=>{
 const {passed,failed,unknown,rate,criteria,applied}=summarizeQuality115(checks)
 const color=rate===null?'#8796a6':rate>=90?'#198450':rate>=80?'#cc8308':'#bd3b2a'
 const pending=errors.filter(x=>['Chưa xử lý','Đang xử lý'].includes(x.status)).length
 return <details key={name} open={expanded===name}><summary onClick={e=>{e.preventDefault();setExpanded(expanded===name?'':name)}}>
 <span className="qname">{name} {showChecks&&<em>(n={checks.length})</em>} {failed>0&&<span className="qalert">{failed} dưới C</span>} {unknown>0&&<small> · {unknown} chưa xếp loại</small>} {showIssues&&<span className={pending?'qalert':''}><small> · {errors.length} vi phạm{pending?' · '+pending+' còn tồn':''}</small></span>}
 {showChecks&&<span className="qtrack"><i style={{width:(rate??0)+'%',background:color}}/></span>}</span>
 <span className="qrate" style={{color}}>{showChecks?(rate===null?'—':pct(rate)):pending+' tồn'}</span></summary>
 {expanded===name&&<div className="qdetail">{showChecks&&<><strong>{passed} đạt · {failed} chưa đạt · {unknown} chưa xếp loại</strong><p>Tiêu chí đạt {criteria}/{applied} · {applied?pct(100*criteria/applied):'—'}</p>{checks.length>0&&<Records115 items={checks} checks/>}</>}
 {showIssues&&errors.length>0&&<><h4>Vi phạm trong kỳ</h4><Records115 items={errors} checks={false}/><MonthlyBreakdown kind="Vi phạm" rows={errors} period={period}/></>}</div>}</details>
 })}</div>
 {showIssues&&issues.length>0&&<div style={{overflowX:'auto'}}><h4>Vi phạm theo tổ · {period}</h4>
 <div style={{display:'flex',gap:12,alignItems:'start',minWidth:groups.size*110}}>{[...groups.values()].map(g=>{
 const max=Math.max(1,...[...groups.values()].map(t=>t.errors.length)),n=g.errors.length,p=g.errors.filter(openIssue115).length
 return <button type="button" key={g.name} onClick={()=>setExpanded(expanded===g.name?'':g.name)} aria-expanded={expanded===g.name} style={{flex:1,background:'transparent',color:'inherit',border:0,whiteSpace:'normal',cursor:'pointer'}}>
 <span style={{display:'flex',height:108,justifyContent:'end',alignItems:'center',flexDirection:'column'}}><b>{n}</b><span style={{display:'block',width:40,height:80*n/max,background:'#3b82ef',borderRadius:'5px 5px 0 0'}}><i style={{display:'block',height:80*p/max,background:'#c93c3c',borderRadius:'5px 5px 0 0'}}/></span></span>
 <small>{g.name} · {p} tồn</small></button>
 })}</div><small>Đỏ · Còn tồn　 Xanh · Các trạng thái khác</small></div>}</div>
 {showChecks&&<div className="qnote">n là tổng phiếu. Một phiếu đạt vẫn có thể có tiêu chí lỗi. Tỷ lệ đạt = số phiếu từ mức C trở lên / số phiếu đã xếp loại. Màu đỏ dưới 80% · Vàng 80–dưới 90% · Xanh từ 90% · Xám khi chưa có phiếu xếp loại. Bấm tên tổ để xem chi tiết.</div>}
 </div>
}

function focusCounts115(items:{end:string;done:boolean}[],day:string){
 const pending=items.filter(x=>!x.done)
 const late=pending.filter(x=>x.end&&x.end<day).length
 const today=pending.filter(x=>x.end===day).length
 const soon=pending.filter(x=>x.end>day&&x.end<=shift(day,3)).length
 const color=late?'#b83430':today||soon?'#aa6104':pending.length?'#2063bd':items.length?'#148156':'#66768d'
 return {pending:pending.length,late,today,soon,color}
}
function Focus115({stats,reportPeriod,day,plans,reminders,canRemind,canPlan,scope,failed,retry,open,go,viewReminders}:{stats:ReturnType<typeof reminderProgress115>;reportPeriod:string;viewReminders:()=>void;day:string;plans?:Row115[];reminders:Item[];canRemind:boolean;canPlan:boolean;scope:string;failed:boolean;retry:()=>void;open:(id:string)=>void;go:()=>void}){
 const [chosen,pick]=useState('')
 if(!canRemind&&!canPlan)return null
 const cards=['Nhắc việc của tôi','Kế hoạch tuần','Kế hoạch tháng'].map((label,i)=>{
 const list=i?(plans||[]).filter(r=>r.type===(i===1?'TUẦN':'THÁNG')&&!/^hủy$/i.test(r.status)).map(r=>({id:'',title:r.content,end:date(r.toDate),who:r.owner,done:isWorkEnded(r.status||'')})):reminders.map(r=>({id:r.id,title:r.title,end:date(r.deadline)||(r.daily?day:date(r.due)),who:r.daily?'Nhắc hằng ngày':'',done:false}))
 return {label,list,i,...focusCounts115(list,day)}
 }).filter(c=>c.i?canPlan:canRemind)
 const selected=cards.find(c=>c.label===chosen)
 return <section className="hub-panel focus115">
 <style>{`
 .focus115 .fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:10px;margin-top:10px}
 .nk-board .focus115 .fgrid button{display:grid;gap:7px;text-align:left;color:inherit!important;border:1px solid #92afca55!important;border-top:4px solid var(--ink)!important;border-radius:12px!important;background:color-mix(in srgb,var(--ink) 6%,transparent)!important;padding:13px!important;white-space:normal!important;cursor:pointer}
 .focus115 button[aria-expanded=true]{outline:2px solid var(--ink);outline-offset:1px}
 .focus115 .fgrid b{color:var(--ink);font-size:22px}
 .focus115 .fgrid small{font-size:13px}
 .focus115 .remProgress115{display:grid;gap:9px;padding:12px;border:1px solid #93acce55;border-radius:12px;margin-bottom:12px}
 .focus115 .remProgress115 summary{padding:8px 0}
 .focus115 .flist{max-height:420px;overflow:auto;margin-top:14px}
 .focus115 .flist p{border-bottom:1px solid #90a8be42;padding:8px 0;overflow-wrap:anywhere}
 `}</style>
 <div className="hub-line"><h3>Nhắc việc và kế hoạch</h3><small>{fmt(day)} · Kế hoạch của {scope}</small></div>
 <div className="fgrid">{cards.map(c=><button key={c.label} style={{'--ink':c.color} as React.CSSProperties} aria-expanded={chosen===c.label} onClick={()=>pick(chosen===c.label?'':c.label)}>
 <strong>{c.label} ▾</strong>
 {c.i&&!plans?<span>{failed?'Chưa tải được kế hoạch':'Đang tải…'}</span>:<>
 <span><b>{c.pending}</b> {c.i?'còn lại / '+c.list.length:'cần xử lý'}</span>
 <small>{c.late} quá hạn · {c.today} hôm nay · {c.soon} sắp hạn</small>
 {c.i===0?<><small>Một lần trong kỳ · {stats.done}/{stats.single.length} hoàn thành · {percent115(stats.done,stats.single.length)}</small>
 <span className="vtrack" style={{height:7}}><i style={{background:'#119568',width:100*stats.done/(stats.single.length||1)+'%'}}/></span>
 <small>Hằng ngày · {stats.confirmed}/{stats.daily.length} đã xác nhận hôm nay</small>
 <span className="vtrack" style={{height:7}}><i style={{background:'#119568',width:100*stats.confirmed/(stats.daily.length||1)+'%'}}/></span></>:<>
 <small>Đã hoàn thành {c.list.length-c.pending}/{c.list.length} · {percent115(c.list.length-c.pending,c.list.length)}</small>
 <span className="vtrack" style={{height:7}}>{[c.late,c.today+c.soon,c.pending-c.late-c.today-c.soon,c.list.length-c.pending].map((n,i)=><i key={i} style={{width:100*n/(c.list.length||1)+'%',background:['#c53c36','#dd961f','#4383dc','#179266'][i]}}/>)}</span></>}
 </>}</button>)}</div>
 <small>Sắp hạn trong 3 ngày tới · Kế hoạch theo tuần và tháng hiện tại.</small>
 {failed&&<button onClick={retry}>Tải lại kế hoạch</button>}
 {selected&&(!selected.i||plans)&&<div className="flist">
 {!selected.i&&<><ReminderProgress115 stats={stats} period={reportPeriod} open={open}/><strong>Nhắc việc cần xử lý hiện tại · {selected.pending}</strong></>}
 {!selected.pending&&<p>Không còn mục cần xử lý.</p>}
 {selected.list.filter(x=>!x.done).sort((a,b)=>(a.end||'9999').localeCompare(b.end||'9999')).map((x,i)=><p key={i}><strong style={{color:x.end&&x.end<day?'#c43c38':undefined}}>{fmt(x.end)}</strong> · {x.id?<button onClick={()=>open(x.id)}>{x.title}</button>:x.title} {x.who&&' · '+x.who}</p>)}
 {!selected.i&&<button className="flowClose" onClick={viewReminders}>Mở tất cả nhắc việc ↗</button>}{!!selected.i&&<button className="flowClose" onClick={go}>Mở Kế hoạch ↗</button>}</div>}
 </section>
}

function openIssue115(r:Row115){return ['Chưa xử lý','Đang xử lý'].includes(r.status)}
function isBad115(r:Row115){
 const code=String(r.result||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').trim()
 return code==='khong dat'||code==='kem'
}
function Criteria115({row}:{row:Row115}){
 const query=useQuery({queryKey:['criteria115',row.department,row.id,row.row_no,row.date],gcTime:60000,queryFn:async({signal})=>{
  const params=new URLSearchParams({module:'checklists',department:row.department||'',from:date(row.date),to:date(row.date),checklistRow:String(row.row_no)})
  const response=await fetch('/api/modules?'+params,{signal,cache:'no-store'})
  if(!response.ok)throw Error()
  const d=await response.json()
  if(!row.id||!row.row_no||!d.canViewChecklistHistory||!Array.isArray(d.details)||!Array.isArray(d.rows))throw Error()
  const headers=d.rows.filter((x:Row115)=>x.id===row.id)
  if(headers.length!==1||String(headers[0].row_no)!==String(row.row_no)||headers[0].staffId!==row.staffId||headers[0].department!==row.department)throw Error()
  return (d.details as Row115[]).filter(x=>x.formId===row.id&&isBad115(x)).sort((a,b)=>Number(a.order)-Number(b.order))
 }})
 if(query.isPending)return <p role="status">Đang tải tiêu chí…</p>
 if(query.isError)return <p role="alert">Chưa đối chiếu được phiếu này. <button onClick={()=>query.refetch()}>Thử lại</button></p>
 return <>{query.data.length!==Number(row.fail)&&<p role="alert">Tìm thấy {query.data.length}/{row.fail} tiêu chí lỗi. Kiểm tra lại phiếu gốc.</p>}
 {query.data.map((x,i)=><article key={i}><b>{x.order||i+1}. {x.content||x.criterionId} · {x.result}</b>
 {x.detail&&<div>{x.detail}</div>}<div>{x.note||'Chưa có ghi chú lỗi'}</div></article>)}</>
}
function Records115({items,checks}:{items:Row115[];checks:boolean}){
 const [limit,more]=useState(8),[id,select]=useState('')
 const list=[...items].sort((a,b)=>Number(!checks&&openIssue115(b))-Number(!checks&&openIssue115(a))||date(b.date).localeCompare(date(a.date)))
 return <div className="records115">
 {!list.length&&<p>Không có mục trong nhóm này.</p>}
 {list.slice(0,limit).map((r,i)=>{
 const key=String(r.row_no||i)+'-'+r.id
 const line=<><strong>{checks?r.formName||r.formCode||'Phiếu giám sát':r.errorName||r.errorId||'Vi phạm'}</strong>
 <div>{[fmt(date(r.date)),r.department,r.person||r.staffId,checks?r.supervisor&&'Giám sát bởi '+r.supervisor:r.level].filter(Boolean).join(' · ')}</div>
 <b style={{color:(checks?Number(r.fail)>0:openIssue115(r))?'#c23e30':'#24765f'}}>{checks?[r.percentRank,Number(r.fail||0)+' tiêu chí lỗi',Number(r.fail)>0?(id===key?'Thu gọn ▴':'Xem lỗi ▾'):''].filter(Boolean).join(' · '):r.status}</b></>
 return <div key={key}>{checks&&Number(r.fail)>0?<button type="button" aria-expanded={id===key} onClick={()=>select(id===key?'':key)}>{line}</button>:line}
 {r.note&&<div>{r.note}</div>}{checks&&id===key&&Number(r.fail)>0&&<Criteria115 row={r}/>}</div>
 })}
 {limit<list.length&&<button className="flowClose" onClick={()=>more(limit+8)}>Xem thêm · còn {list.length-limit}</button>}</div>
}
function Quick115({rows,issues,showChecks,showIssues,backlog,goals}:{goals?:React.ReactNode;backlog:Row115[];rows:Row115[];issues:Row115[];showChecks:boolean;showIssues:boolean}){
 const [selected,choose]=useState('')
 const failed=rows.filter(r=>summarizeQuality115([r]).failed)
 const faults=rows.filter(r=>Number(r.fail)>0)
 const pending=issues.filter(openIssue115)
 const q=summarizeQuality115(rows),minor=['Phiếu dưới mức C','Lỗi vi phạm','Tồn mọi kỳ']
 const cards=[
 {title:'Phiếu giám sát',list:rows,checks:true,caption:summarizeQuality115(rows).passed+' đạt · '+summarizeQuality115(rows).unknown+' chưa xếp loại',ink:'#2266bd'},
 {title:'Tỷ lệ phiếu đạt',list:rows.filter(r=>summarizeQuality115([r]).passed),checks:true,caption:q.passed+' / '+(q.passed+q.failed)+' phiếu đã xếp loại',ink:q.rate===null?'#64748b':q.rate>=90?'#12825b':q.rate>=80?'#ad6409':'#bd3636'},
 {title:'Phiếu dưới mức C',list:failed,checks:true,caption:'Theo xếp loại của mẫu',ink:'#b83430'},
 {title:'Phiếu có lỗi',list:faults,checks:true,caption:faults.reduce((n,r)=>n+Number(r.fail),0)+' tiêu chí chưa đạt',ink:'#b56806'},
 {title:'Lỗi vi phạm',list:issues,checks:false,caption:'Tất cả trạng thái',ink:'#2266bd'},
 {title:'Vi phạm còn tồn',list:pending,checks:false,caption:'Chưa hoặc đang xử lý',ink:'#b83430'},
 {title:'Tồn mọi kỳ',list:backlog,checks:false,caption:'Gồm cả kỳ trước',ink:'#b83430'}
 ].filter(c=>c.checks?showChecks:showIssues)
 const current=cards.find(c=>c.title===selected)
 return <><style>{`
 .nk-board .quick115{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(148px,100%),1fr));gap:9px;margin:12px 0}
 .nk-board .quick115 button{display:grid!important;gap:5px;align-content:start;border:1px solid #95aec64a!important;border-left:4px solid var(--ink)!important;background:color-mix(in srgb,var(--ink) 7%,transparent)!important;color:inherit!important;border-radius:12px!important;text-align:left!important;white-space:normal!important;padding:12px!important;cursor:pointer}
 .quick115 b{font-size:24px;color:var(--ink)}.quick115 button[aria-expanded=true]{outline:2px solid var(--ink)}
 .records115{max-height:380px;overflow:auto;overflow-wrap:anywhere}
 .records115>div{border-bottom:1px solid #96aac144;padding:10px 0;font-size:14px;line-height:1.6}
 .nk-board .records115>div>button{background:none!important;text-align:left!important;white-space:normal!important;border:none!important;color:inherit!important;padding:0!important;width:100%;cursor:pointer}
 .records115 article{padding:9px 12px;margin:5px 0;background:#ef8c3714;border-left:3px solid #ed9840}
 .quickDetail115{padding:12px;border:1px solid #97b5d455;border-radius:12px}
 @media(max-width:620px){.nk-board .quick115{grid-template-columns:repeat(2,minmax(0,1fr))}.quick115 button:last-child:nth-child(odd){grid-column:1/-1}}
 `}</style>
 <div className="quick115">{cards.filter(c=>!minor.includes(c.title)).map(c=><button type="button" key={c.title} style={{'--ink':c.list.length||c.title==='Tỷ lệ phiếu đạt'?c.ink:'#64748b'} as React.CSSProperties} aria-expanded={selected===c.title} onClick={()=>choose(selected===c.title?'':c.title)}><strong>{c.title} ▾</strong><b>{c.title==='Tỷ lệ phiếu đạt'?percent115(q.passed,q.passed+q.failed):c.list.length}</b><small>{c.caption}</small></button>)}</div><div className="hub-tools">{cards.filter(c=>minor.includes(c.title)).map(c=><button key={c.title} aria-pressed={selected===c.title} onClick={()=>choose(selected===c.title?'':c.title)}>{c.title} · {c.list.length}</button>)}</div>
 {current&&<div className="quickDetail115"><div className="hub-line"><strong>{selected} · {current.list.length}</strong><button className="flowClose" onClick={()=>choose('')}>Đóng ×</button></div>{selected==='Phiếu giám sát'&&goals&&<><h4>Thực hiện chỉ tiêu · Kỳ hiện tại</h4>{goals}<h4>Danh sách trong kỳ báo cáo</h4></>}<Records115 key={selected} items={current.list} checks={current.checks}/></div>}</>
}

async function scoped115(module:string,scope:string[],params:Record<string,string>,signal:AbortSignal){
 const pages=await Promise.all(scope.map(async department=>{
  const url=new URLSearchParams({module,...params,department})
  const res=await fetch('/api/modules?'+url,{signal,cache:'no-store'})
  if(!res.ok)throw Error('Không tải được dữ liệu trong phạm vi tài khoản.')
  const data=await res.json()
  if(!Array.isArray(data.rows)||module==='checklists'&&data.canViewChecklistHistory===false)throw Error('Không có dữ liệu hợp lệ trong quyền hiện tại.')
  return data as {rows:Row115[];forms?:Row115[];staff?:Row115[];departments?:string[]}
 }))
 return {rows:pages.flatMap(x=>x.rows),forms:pages.flatMap(x=>x.forms||[]),staff:pages.flatMap(x=>x.staff||[]),names:[...new Set(pages.flatMap(x=>x.departments||[]))]}
}

function KpiOverview115({rows}:{rows:Row115[]}){
 const tones:Record<string,string>={'XUẤT SẮC':'#2563eb','TỐT':'#15925b','KHÁ':'#0786a3','TRUNG BÌNH':'#cb8109','CHƯA ĐẠT':'#c83a33'}
 const scores=rows.filter(r=>String(r.total??'').trim()&&Number.isFinite(Number(r.total))),distribution=new Map<string,number>()
 for(const r of rows){const label=String(r.ranking||'Chưa xếp loại').trim().toUpperCase();distribution.set(label,(distribution.get(label)||0)+1)}
 return <>{!!rows.length&&<p><b>Trung bình {scores.length?(scores.reduce((s,r)=>s+Number(r.total),0)/scores.length).toLocaleString('vi-VN',{maximumFractionDigits:1}):'—'} điểm · {scores.length}/{rows.length} có điểm</b> {[...distribution].map(([k,n])=><span key={k} style={{color:tones[k]}}> · {k} {n}</span>)}</p>} <div className="vgrid">{!rows.length&&<p>Chưa có KPI tháng này.</p>}{rows.map((r,i)=>{
 const points=Number(r.total)||0,color=tones[String(r.ranking||'').trim().toUpperCase()]||'#3b74b7'
 return <details key={r.staffId||i}><summary className="vrow" style={{cursor:'pointer'}}><span className="vline"><strong>{r.name||r.staffId}</strong><b style={{color}}>{scores.includes(r)?points.toLocaleString('vi-VN')+' điểm':'Chưa có điểm'}</b></span>
 <span className="vtrack"><i style={{width:Math.min(100,Math.max(0,points))+'%',background:color}}/></span><small>{r.department} · {r.ranking||'Chưa xếp loại'}</small></summary>
 <p>Giao việc {r.taskScore??'—'} · Giám sát {r.checklistScore??'—'} · Vi phạm {r.violationScore??'—'}</p></details>
 })}</div></>
}

function reminderProgress115(rows:Item[],day:string,from:string,to:string){
 const single:Item[]=[],daily:Item[]=[],undated:Item[]=[]
 for(const r of rows){
  if(r.kind!=='reminder'||/^h[uủ]y$/i.test((r.status||'').trim()))continue
  if(r.daily){
   const begin=date(r.due)||date(r.start)
   if(!ended(r)&&(!begin||begin<=day||!!date(r.deadline)&&date(r.deadline)<=day))daily.push(r)
   continue
  }
  const d=due(r)
  if(!d){undated.push(r);continue}
  if((!from&&!to)||(!!from&&!!to&&d>=from&&d<=to))single.push(r)
 }
 return {single,daily,undated,done:single.filter(ended).length,confirmed:daily.filter(x=>x.daily_done_today).length}
}
function percent115(n:number,total:number){
 return total?(100*n/total).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'
}
function ReminderProgress115({stats,period,open}:{stats:ReturnType<typeof reminderProgress115>;period:string;open:(id:string)=>void}){
 const [tab,choose]=useState('Một lần')
 const list=tab==='Một lần'?stats.single:tab==='Hằng ngày'?stats.daily:stats.undated
 const done=(x:Item)=>x.daily?!!x.daily_done_today:ended(x)
 const n=list.filter(done).length
 return <div className="remProgress115">
 <div className="hub-line"><strong>Tiến độ nhắc việc của tôi</strong><div className="hub-tools">{['Một lần','Hằng ngày','Chưa đặt ngày'].map(k=><button key={k} aria-pressed={tab===k} onClick={()=>choose(k)}>{k}</button>)}</div></div>
 <small>{tab==='Một lần'?period+' · Theo hạn hoàn thành, nếu thiếu thì theo ngày nhắc':tab==='Hằng ngày'?'Lượt xác nhận hôm nay · Không cộng dồn các ngày trước':'Nhắc một lần chưa có ngày · Ngoài tỷ lệ trong kỳ'}</small>
 <div className="vline"><b>{n}/{list.length} {tab==='Hằng ngày'?'đã xác nhận':'hoàn thành'}</b><strong>{percent115(n,list.length)}</strong></div>
 <span className="vtrack"><i style={{background:'#119568',width:100*n/(list.length||1)+'%'}}/></span>
 {!list.length?<p>Chưa có nhắc việc trong nhóm này.</p>:<details><summary style={{cursor:'pointer'}}>Xem danh sách · {list.length} mục</summary>
 {[...list].sort((a,b)=>Number(done(a))-Number(done(b))||(due(a)||'9999').localeCompare(due(b)||'9999')).map(x=><button className="hub-row" key={x.id} onClick={()=>open(x.id)}><strong>{x.title}</strong><span>{x.daily?'Hôm nay':fmt(due(x))}</span><span>{done(x)?x.daily?'Đã xác nhận':'Hoàn thành':x.daily?'Chưa xác nhận':x.status||'Chưa thực hiện'}</span></button>)}</details>}
 </div>
}

function Lazy115({children}:{children:React.ReactNode}){
 const el=useRef<HTMLDivElement>(null),[active,show]=useState(false)
 useEffect(()=>{
  if(!el.current||typeof IntersectionObserver==='undefined'){show(true);return}
  const io=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){show(true);io.disconnect()}},{rootMargin:'400px'})
  io.observe(el.current);return ()=>io.disconnect()
 },[])
 return <div ref={el}>{active?children:<button onClick={()=>show(true)}>Xem hiệu suất hoạt động tháng này</button>}</div>
}

function trackRows115(rows:Item[],who:string,role:string){
 return rows.filter(r=>r.kind==='reminder'&&!/^h[uủ]y$/i.test((r.status||'').trim())&&
 (role==='Tôi tạo'?r.owner_id===who:role==='Tôi theo dõi'?r.observers?.includes(who):r.performers?.length?r.performers.includes(who):r.owner_id===who))
}
function Tracker115({rows,who,names,day,from,to,invalid,open,more}:{rows:Item[];who:string;names:Record<string,string>;day:string;from:string;to:string;invalid:boolean;open:(id:string)=>void;more:()=>void}){
 const [role,setRole]=useState('Tôi thực hiện'),[cycle,setCycle]=useState('Một lần'),[state,setState]=useState('Tất cả'),[search,setSearch]=useState('')
 const related=trackRows115(rows,who,role),mine=role==='Tôi thực hiện',daily=cycle==='Hằng ngày'
 const stats=reminderProgress115(related,day,from,to)
 const late=(r:Item)=>!ended(r)&&!!due(r)&&due(r)<day
 const lists:Record<string,Item[]>={'Một lần':invalid?[]:stats.single,'Hằng ngày':stats.daily,'Chưa đặt ngày':stats.undated,'Quá hạn mọi kỳ':related.filter(r=>!r.daily&&late(r))}
 const list=lists[cycle],done=(r:Item)=>daily?mine&&!!r.daily_done_today:ended(r)
 const n=list.filter(done).length,over=list.filter(late).length
 const flags:Record<string,(r:Item)=>boolean>={'Tất cả':()=>true}
 if(!daily||mine){flags[daily?'Đã xác nhận':'Hoàn thành']=done;flags[daily?'Chờ xác nhận':'Còn lại']=r=>!done(r)}
 if(!daily&&cycle==='Một lần'){flags['Quá hạn']=late;flags['Hôm nay']=r=>!done(r)&&due(r)===day;flags['Sắp hạn']=r=>!done(r)&&due(r)>day&&due(r)<=shift(day,3)}
 const name=(id:string)=>id===who?'Tôi':names[id]||'Thành viên'
 const people=(r:Item)=>r.performers?.length?r.performers.map(name).join(', '):'Người tạo tự thực hiện'
 const visible=list.filter(flags[state]||flags['Tất cả']).filter(r=>[r.title,people(r),name(r.owner_id)].join(' ').toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>Number(done(a))-Number(done(b))||(due(a)||'9999').localeCompare(due(b)||'9999'))
 const reset=()=>{setState('Tất cả');setSearch('')}
 const slices=[{name:'Đã xong',value:n,color:'#128254'},{name:'Quá hạn',value:daily?0:over,color:'#c43c38'},{name:'Còn lại',value:list.length-n-(daily?0:over),color:'#5088d9'}]
 return <section className="hub-panel">
 <div className="hub-line"><h3>Theo dõi nhắc việc</h3><button onClick={more}>Mở Nhắc việc ↗</button></div>
 <p>Theo tài khoản đăng nhập · Độc lập với bộ lọc tổ và nhân viên</p>
 <div className="hub-tools">{['Tôi thực hiện','Tôi tạo','Tôi theo dõi'].map(k=><button key={k} aria-pressed={role===k} onClick={()=>{setRole(k);reset()}}>{k}</button>)}</div>
 <div className="hub-tools" style={{marginBlock:12}}>{Object.keys(lists).map(k=><button key={k} aria-pressed={cycle===k} onClick={()=>{setCycle(k);reset()}}>{k} · {lists[k].length}</button>)}</div>
 <small>{daily?'Đang áp dụng hôm nay · '+fmt(day)+(mine?' · Xác nhận cá nhân':' · Chưa có dữ liệu xác nhận từng người'):cycle==='Một lần'?invalid?'Khoảng ngày không hợp lệ':(from?fmt(from)+' – '+fmt(to):'Tất cả các kỳ')+' · Theo hạn hoàn thành hoặc ngày nhắc':cycle==='Chưa đặt ngày'?'Nhắc một lần chưa đặt ngày, ngoài tỷ lệ trong kỳ':'Nhắc một lần chưa hoàn thành từ các kỳ đến trước hôm nay'}</small>
 {list.length>0&&(!daily||mine)&&<div style={{display:'flex',alignItems:'center',gap:16,flexWrap:'wrap'}}>
 <PieChart width={120} height={120}><Pie data={slices} dataKey="value" innerRadius={37} outerRadius={54} isAnimationActive={false}>{slices.map(v=><Cell key={v.name} fill={v.color}/>)}</Pie></PieChart>
 <div style={{flex:'1 1 180px'}}><h3>{percent115(n,list.length)} · {n}/{list.length} {daily?'đã xác nhận':'hoàn thành'}</h3>
 <span className="vtrack"><i style={{width:n*100/list.length+'%',background:'#128254'}}/></span>
 <small>{list.length-n} còn lại {!daily&&over>0&&<b style={{color:'#c43c38'}}> · Trong đó {over} quá hạn</b>}</small></div></div>}
 <div className="hub-tools">{Object.keys(flags).map(k=><button key={k} aria-pressed={state===k} onClick={()=>setState(k)}>{k} · {list.filter(flags[k]).length}</button>)}<input type="search" aria-label="Tìm nhắc việc" value={search} placeholder="Tìm tên việc, người…" onChange={e=>setSearch(e.target.value)}/></div>
 <div className="records115">{!visible.length&&<p>Không có nhắc việc phù hợp.</p>}{visible.map(r=><div key={r.id}><button onClick={()=>open(r.id)}>
 <strong>{r.title} ↗</strong> · <b style={{color:done(r)?'#16815a':!daily&&late(r)?'#c43c38':undefined}}>{daily?mine?done(r)?'Đã xác nhận hôm nay':'Chờ xác nhận hôm nay':'Hằng ngày':ended(r)?'Hoàn thành':late(r)?'Quá hạn':r.status}</b>
 <br/><small>{daily?'Hôm nay':fmt(due(r))} · Tạo bởi {name(r.owner_id)} · Thực hiện · {people(r)}{r.performers?.length>0&&Array.isArray(r.received_by)&&' · Đã nhận '+r.performers.filter(id=>r.received_by?.includes(id)).length+'/'+r.performers.length}</small></button></div>)}</div></section>
}
