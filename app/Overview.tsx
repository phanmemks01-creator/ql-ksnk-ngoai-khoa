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
 const reminders=can("reminders")?own.filter(x=>x.kind==='reminder'&&!ended(x)&&!x.daily_done_today&&(!date(x.due)||date(x.due)<=day)):[]
 const tasks=all.filter(x=>can('tasks')&&x.kind==='task'&&!/^hủy$/i.test(x.status))
 const units=[...new Set([...tasks.map(x=>x.dept),...members.map(s=>s.department),...managed].filter(Boolean))]
 const memberIds=new Map(Object.entries(feed.codes||{}).map(([id,code])=>[code,id]))
 const roster=[...new Set([...tasks.filter(x=>!dept||x.dept===dept).flatMap(x=>x.performers||[]),...members.filter(m=>!dept||m.department===dept).map(m=>memberIds.get(m.id)).filter((v):v is string=>!!v)])].filter(id=>id!==who)
 const liveTasks=tasks.filter(x=>(!dept||x.dept===dept)&&(!person||assigned(x,person)))
 const pool=liveTasks.filter(x=>!status||phase(x)===status)
 const scope=pool.filter(x=>!invalid&&(!from||due(x)>=from&&due(x)<=to))
 const late=(x:Item)=>!!due(x)&&due(x)<day&&!ended(x)

 const sets:Record<string,Item[]>={'Tổng công việc':scope,'Hôm nay':liveTasks.filter(x=>due(x)===day&&!ended(x)),'Sắp đến hạn':liveTasks.filter(x=>!ended(x)&&due(x)>day&&due(x)<=shift(day,3)),'Quá hạn':liveTasks.filter(late),'Ưu tiên':liveTasks.filter(x=>high(x)&&!ended(x)),'Nhắc việc':reminders,'Chưa đặt hạn':liveTasks.filter(x=>!due(x)&&!ended(x)),'Mới giao':liveTasks.filter(x=>date(x.assigned)>=shift(day,-6)&&date(x.assigned)<=day).sort((a,b)=>date(b.assigned).localeCompare(date(a.assigned)))}
 for(const k of groups.slice(1,4))sets[k]=scope.filter(x=>phase(x)===k)
 sets['Chờ phê duyệt']=liveTasks.filter(x=>x.waiting&&!ended(x)&&(review||assigned(x,who)))
 const myToday=liveTasks.filter(x=>!ended(x)&&(late(x)||due(x)===day||date(x.assigned)===day||(!!date(x.start||x.assigned)&&date(x.start||x.assigned)<=day&&due(x)>=day))).sort((a,b)=>Number(late(b))-Number(late(a))||Number(high(b))-Number(high(a))||(due(a)||'9999').localeCompare(due(b)||'9999'))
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
  return {forms:(json.forms||[]) as Row115[],staff:(json.staff||[]) as Record<string,string>[],rows:(json.rows as Record<string,string>[]).filter(r=>date(r.date)>=month&&date(r.date)<=day),names:(json.departments||[]).filter((v:unknown)=>typeof v==='string') as string[]}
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
 const query=useQuery({queryKey:[who,extra,day,dept],enabled:!!extra&&!sample&&(extra==='Lịch họp'||can(moduleKey)),queryFn:async({signal})=>{
  const week=extra==='Tuần',meeting=extra==='Lịch họp'
  const f=extra==='Hôm nay'?day:week?monday:month,t=extra==='Hôm nay'?day:week?shift(monday,6):endMonth
  const r=await fetch(meeting?'/api/resources':'/api/modules?module=' +moduleKey+'&dashboard=1&department='+encodeURIComponent(dept)+'&from='+f+'&to='+t+(moduleKey!=='plans'||extra==='Hôm nay'?'':'&type='+encodeURIComponent(week?'TUẦN':'THÁNG')),meeting?{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'upcoming',who})}:{signal,cache:'no-store'})
  if(!r.ok)throw Error('Không lấy được dữ liệu trong quyền hiện tại.')
  const d=await r.json()

  return (meeting?d:d.rows) as Record<string,string>[]
 }})
 const result=(query.data||[]).filter(r=>extra==='Lịch họp'||((!dept||r.department===dept)&&(!person||(moduleKey==='plans'?(!team||!!feed.names[person]&&String(r.owner||'').split(/[,;\n]/).some(v=>v.trim()===feed.names[person])):!!feed.codes[person]&&r.staffId===feed.codes[person]))))
 const personal=person?result.find(x=>feed.codes[person]&&x.staffId===feed.codes[person]):undefined 
 const showQuality=!sample
 const reportEnd=to&&to<day?to:day
 const localPeriod=!!from&&from>=month
 const other=useQuery({queryKey:[who,'quality-period',dept,from,reportEnd],enabled:!sample&&!invalid&&!localPeriod&&can('checklists')&&can('checklists','history'),gcTime:60000,queryFn:async({signal})=>{
  const res=await fetch('/api/modules?module=checklists&checklistMode=headers&department='+encodeURIComponent(dept)+'&from='+from+'&to='+reportEnd,{signal,cache:'no-store'})
  const json=await res.json()
  if(!res.ok||json.canViewChecklistHistory===false||!Array.isArray(json.rows))throw Error('Không tải được phiếu trong kỳ.')
  return json.rows as Row115[]
 }})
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
 const actions=review?['Quá hạn','Chờ phê duyệt','Hôm nay','Sắp đến hạn','Ưu tiên']:['Quá hạn','Hôm nay','Sắp đến hạn','Ưu tiên','Chờ phê duyệt']
 const label=(g:string)=>g==='Hôm nay'?'Đến hạn hôm nay':g==='Sắp đến hạn'?'Hạn trong 3 ngày tới':g==='Chờ phê duyệt'&&!review?'Việc của tôi chờ duyệt':g==='Nhắc việc'?'Nhắc việc của tôi':g
 const tile=(g:string)=><button key={g} style={{'--accent':colors[groups.indexOf(g)]} as React.CSSProperties} aria-pressed={bucket===g} onClick={()=>{select(g);reveal()}}><span>{label(g)}</span><b>{sets[g].length}</b><ArrowUpRight size={15}/></button>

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
 <div className="hub-line"><strong>{canCheck&&('Tổng '+reportChecks?.length+' phiếu ')}{can('violations')&&(' · '+reportIssues?.length+' vi phạm')}</strong><small>Theo ngày giám sát và ngày vi phạm</small></div>
 <QualityBars115 key={reportLabel+dept+person} rows={reportChecks||[]} issues={reportIssues||[]} names={names115} period={reportLabel} showChecks={canCheck} showIssues={can('violations')}/>
 </>}
 {options.alerts&&<><small>Chỉ tiêu và thống kê tháng hiện tại · {fmt(month)} – {fmt(day)}</small>
 <div className="flowMetrics">
 {canCheck&&<><button onClick={()=>setAnalysis(analysis==='checks'?'':'checks')}>Phiếu giám sát · tháng<b>{checks?.length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='today'?'':'today')}>Phiếu hôm nay<b>{checks?.filter(r=>date(r.date)===day).length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='checks'?'':'checks')}>Tỷ lệ tiêu chí đạt<b>{sum('applied')?(sum('pass')*100/sum('applied')).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='checks'?'':'checks')}>Tiêu chí chưa đạt<b>{checks?sum('fail'):'—'}</b></button></>}
 {can('violations')&&<><button onClick={()=>setAnalysis(analysis==='issues'?'':'issues')}>Vi phạm tháng này<b>{issues?.filter(r=>date(r.date)>=month&&date(r.date)<=day).length??'—'}</b></button>
 <button onClick={()=>setAnalysis(analysis==='open'?'':'open')}>Còn tồn mọi kỳ<b>{outstanding?.length??'—'}</b></button></>}
 </div>
 {monthly.isError&&<p role="alert">{monthly.error.message}</p>}{violations.isError&&<p role="alert">{violations.error.message}</p>}
 {canCheck&&checks&&['checks','today'].includes(analysis)&&(!person&&['hospital','team'].includes(rights?.checklists?.history||'')?<Goals115 key={analysis+dept+who} forms={monthly.data?.forms||[]} rows={checks} day={day} dept={dept} personal={false} initialCycle={analysis==='today'?'Ngày':'Tháng'}/>:<MonthlyBreakdown key={analysis+dept+person} period={analysis==='today'?'Hôm nay':'Tháng này'} kind="Giám sát" rows={analysis==='today'?checks.filter(r=>date(r.date)===day):checks}/>)}
 {can('violations')&&issues&&['issues','open'].includes(analysis)&&<MonthlyBreakdown key={analysis+dept+person} period={analysis==='open'?'Tồn mọi kỳ':'Tháng này'} kind="Vi phạm" rows={analysis==='open'?outstanding||[]:issues.filter(r=>date(r.date)>=month&&date(r.date)<=day)}/>}
 </>}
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
{team&&<><h3>Cần xử lý · {fmt(day)}</h3><div className="hub-cards flowFive">{actions.map(tile)}</div></>}
 {!sample&&(options.work||options.meetings)&&<div className="personal115">
 {options.work&&<section><h3>{person===who?'Việc của tôi hôm nay':person?'Việc hôm nay · '+feed.names[person]:'Việc hôm nay · '+(dept||scopeName)} <b>{myToday.length}</b></h3>
 <small>Quá hạn, đến hạn, mới giao hoặc đang thực hiện trong ngày</small>
 {myToday.slice(0,5).map(x=><button key={x.id} onClick={()=>open(x.id)}><span>{x.title}<small>{[team&&!person?x.dept:'',team&&!person?x.performers?.map(id=>feed.names[id]).filter(Boolean).join(', '):'',fmt(due(x))].filter(Boolean).join(' · ')}</small></span><em data-done={ended(x)}>{x.status||'Mới'}</em></button>)}
 {myToday.length>5&&<button onClick={()=>{select('Việc cần làm');reveal()}}>Xem tất cả {myToday.length} việc →</button>}{!myToday.length&&<p>Chưa có việc hôm nay.</p>}</section>}
 {options.meetings&&<section><h3>Họp hôm nay <b>{meetings.data?.length??'—'}</b></h3><small>{fmt(day)} · Giờ Việt Nam</small>
 {meetings.isError?<p>Chưa tải được lịch họp.</p>:meetings.isPending?<p>Đang tải lịch họp…</p>:!meetings.data.length?<p>Không có cuộc họp hôm nay.</p>:meetings.data.slice(0,5).map((m,i)=><a href="/ngoai-khoa?work=meeting" key={i}><time>{new Date(m.starts).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'})}</time>{m.title}</a>)}
 <a href="/ngoai-khoa?work=meeting">Mở lịch họp →</a></section>}</div>}
{!team&&<div className="hub-cards flowFive">{actions.map(tile)}</div>}
 <div className="hub-tools">{['Chưa đặt hạn','Nhắc việc','Mới giao'].filter(k=>k!=='Nhắc việc'||can('reminders')).map(g=><button key={g} aria-pressed={bucket===g} onClick={()=>{select(g);reveal()}}>{g==='Mới giao'?'Mới giao · 7 ngày':g==='Nhắc việc'?'Nhắc việc của tôi đến hôm nay':g} <b>{sets[g].length}</b></button>)}</div>
{bucket&&<>
 <div className="hub-panel" ref={listing} style={{scrollMarginTop:90}}><div className="hub-line"><h3><ListChecks size={18}/> {label(bucket)} · {visible.length}</h3><button className="flowClose" onClick={()=>select('')}>Đóng ×</button>
 <div className="hub-tools">{['Danh sách','Bảng','Kanban','Lịch','Tiến độ'].map(k=><button key={k} aria-pressed={view===k} onClick={()=>tab(k)}>{k}</button>)}</div></div>
 {segment&&<button onClick={()=>segmentBy('')}>{segment} ×</button>}
 {detail&&<p role="status">Mẫu · {detail}</p>}
 {!visible.length?<p>Không có công việc trong nhóm này.</p>:view==='Lịch'?<><Calendar start={due(visible.find(x=>due(x))||visible[0])||day} events={visible.filter(due).map(x=>({id:x.id,title:x.title,date:due(x)}))} open={open}/><p>{visible.filter(x=>!due(x)).length} việc chưa đặt hạn</p></>:view==='Kanban'||view==='Tiến độ'?<div className={view==='Kanban'?'hub-board':'hub-progress'}>{groups.slice(1,4).map(g=>{const items=visible.filter(x=>phase(x)===g);return <div key={g}><strong>{g} · {items.length}</strong><progress value={items.length} max={visible.length}/>{items.map(x=><button key={x.id} onClick={()=>open(x.id)}>{x.title}<small>{fmt(due(x))}</small></button>)}</div>})}</div>:<TaskRows key={bucket+view+segment+period+dept+person+status+from+to} rows={visible} open={open} grid={view==='Bảng'}/>}
 </div>
</>}
<div className="hub-line"><h3>Kỳ báo cáo</h3>
 <div className="hub-tools">
 <select aria-label="Thời gian" value={period} onChange={e=>{range(e.target.value);setAnalysis('');select('')}}>{['Hôm nay','Tuần này','Tháng này','Khoảng ngày','Tất cả'].map(k=><option key={k}>{k}</option>)}</select>
 {period==='Khoảng ngày'&&custom.map((v,i)=><input type="date" aria-label={i?'Đến ngày':'Từ ngày'} key={i} value={v} onChange={e=>{dates(custom.map((a,j)=>j===i?e.target.value:a));select('')}}/>)}
 <select aria-label="Trạng thái" value={status} onChange={e=>{filter(e.target.value);select('')}}><option value="">Mọi trạng thái</option>{groups.slice(1,4).map(k=><option key={k}>{k}</option>)}</select>
</div></div>
{quality}
 <h3>Tiến độ công việc</h3>
 <small>{invalid?'Vui lòng chọn lại khoảng ngày.':from?'Theo hạn hoàn thành từ '+fmt(from)+' đến '+fmt(to):'Toàn bộ thời gian, gồm việc chưa đặt hạn'}</small>
{!invalid&&<><div className="hub-cards">{groups.slice(0,4).map(tile)}</div>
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
{compare.length>0&&<section className="hub-panel"><h3>{compareTeams?'Tiến độ theo bộ phận':'Tiến độ theo nhân viên'}</h3>
<div className="vgrid">{compare.map((g,i)=>{const rows=scope.filter(g.match);return <Meter115 key={i} label={g.name+' ↗'} n={rows.filter(ended).length} total={rows.length} doing={rows.filter(x=>phase(x)===groups[2]).length} late={sets['Quá hạn'].filter(g.match).length} click={()=>{g.show();select(groups[0]);reveal()}}/>})}</div><small>🟢 Hoàn thành · 🔵 Đang làm · Xám ⁠· Chưa làm</small><br/>
<small>Quá hạn tính đến hôm nay, gồm cả kỳ trước.{!compareTeams?' Việc chung được ghi nhận cho từng người tham gia.':''}</small></section>}
</>}


 {!sample&&<div className="hub-panel"><h3><CalendarDays size={18}/> Kế hoạch, lịch họp và KPI</h3><div className="hub-tools">{['Hôm nay','Tuần','Tháng','Lịch họp','KPI'].filter(k=>k==='Lịch họp'||can(k==='Giám sát'?'checklists':k==='Vi phạm'?'violations':k==='KPI'?'kpi':'plans')).map(k=><button key={k} aria-pressed={extra===k} onClick={()=>choose(extra===k?'':k)}>{k==='Hôm nay'?'Kế hoạch hôm nay':['KPI','Vi phạm','Giám sát'].includes(k)?k+' tháng':k==='Lịch họp'?'Lịch họp · 48 giờ':'Kế hoạch '+k.toLowerCase()}</button>)}</div>
{extra==='Hôm nay'&&<>
 <details open><summary>Kế hoạch tuần và tháng áp dụng hôm nay · {query.data?.length??'—'}</summary>
 {!can('plans')?<p>Chưa có quyền xem kế hoạch.</p>:query.isPending?<p>Đang tải kế hoạch…</p>:query.isError?<p>{query.error.message}</p>:!result.length?<p>Không có kế hoạch trong ngày.</p>:result.map((r,i)=><p key={i}><b>{r.content}</b> · {r.owner} · {r.status} · {fmt(r.toDate)}</p>)}</details></>}
 {extra&&extra!=='Hôm nay'&&(query.isPending?<p>Đang tải…</p>:query.isError?<p role="alert">{query.error.message}</p>:<>
 {extra==='Lịch họp'?<a href="/ngoai-khoa?work=meeting">Mở lịch họp · {result.length} cuộc sắp tới</a>:<button onClick={()=>onOpen(moduleKey)}>{extra==='KPI'?(personal?(feed.names[person]||'Cá nhân')+' · '+personal.total+' điểm · '+personal.ranking:'KPI trong phạm vi được xem'):'Hoàn thành '+result.filter(x=>isWorkEnded(x.status||'')).length+'/'+result.length} ↗</button>}
 {moduleKey==='plans'&&extra!=='Lịch họp'&&<Meter115 label={'Kế hoạch '+extra.toLowerCase()} n={result.filter(x=>isWorkEnded(x.status||'')).length} total={result.length} doing={result.filter(x=>!isWorkEnded(x.status||'')&&/đang/i.test(x.status)).length} late={result.filter(x=>!isWorkEnded(x.status||'')&&!!date(x.toDate)&&date(x.toDate)<day).length}/>}{moduleKey!=='plans'?<MonthlyBreakdown kind={extra} key={extra} rows={result}/>:result.map((r,i)=><p key={i}>{extra==='Lịch họp'?new Date(r.starts).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+' · '+r.title:r.content+' · '+r.status}</p>)}</>)}</div>}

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
 {!!total&&<span className="vtrack"><i style={{width:Math.min(100,n*100/max)+'%',background:work?'#119568':ink}}/>{work&&<i style={{width:doing*100/max+'%',background:'#3984ef'}}/>}</span>}
 {work&&<small>Đang làm {doing} · Chưa làm {total-n-doing}</small>}</>
 return click?<button type="button" className="vrow" onClick={click}>{body}</button>:<div className="vrow">{body}</div>
}
function Goals115({forms,rows,day,dept,personal,initialCycle}:{forms:Row115[];rows:Row115[];day:string;dept:string;personal:boolean;initialCycle:string}){
 const [cycle,set]=useState(initialCycle),[compare,toggle]=useState(false)
 const [start,end]=bounds115(day,cycle)
 const more=useQuery({queryKey:['goal115',day,dept,cycle],enabled:start<day.slice(0,7)+'-01',gcTime:0,queryFn:async({signal})=>{
 const r=await fetch('/api/modules?module=checklists&checklistMode=headers&department='+encodeURIComponent(dept)+'&from='+start+'&to='+day,{signal,cache:'no-store'})
 const data=await r.json()
 if(!r.ok||data.canViewChecklistHistory===false||!Array.isArray(data.rows))throw Error('Không tải được kỳ này')
 return data.rows as Row115[]
 }})
 const source=more.isEnabled?more.data:rows
 if(!source)return <p>{more.isError?'Không tải được phiếu. ':'Đang tải…'}<button onClick={()=>set('Tháng')}>Về tháng này</button></p>
 const data=source.filter(r=>(!dept||r.department===dept)&&date(r.date)>=start&&date(r.date)<=day)
 const active=forms.filter(f=>f.department&&(!dept||f.department===dept)&&!/^tạm ng|^ngừng/i.test(f.status||''))
 const names=[...new Set([...active.map(f=>f.department),...data.map(r=>r.department||'Chưa gắn tổ')])]
 const teams=names.map(name=>{
 const list=data.filter(r=>(r.department||'Chưa gắn tổ')===name)
 const goals=active.filter(f=>f.department===name&&f.cycle===cycle&&+f.quota>0&&(!f.since||f.since<=day)).map(f=>({...f,code:f.code,name:f.name,quota:f.quota,n:list.filter(r=>r.formCode===f.code&&(!f.since||date(r.date)>=f.since)).length}))
 return {name,list,goals,n:goals.reduce((a,g)=>a+g.n,0),total:goals.reduce((a,g)=>a+Number(g.quota),0)}
 })
 const missing=teams.flatMap(t=>t.goals).reduce((a,g)=>a+Math.max(0,Number(g.quota)-g.n),0)
 return <div><div className="hub-tools">{['Ngày','Tuần','Tháng','Quý','Năm'].map(x=><button key={x} aria-pressed={cycle===x} onClick={()=>set(x)}>{x}</button>)}<button aria-pressed={compare} onClick={()=>toggle(!compare)}>So sánh chỉ tiêu</button></div>
 <p>{fmt(start)} – {fmt(end)} · Đến {fmt(day)} có <b>{data.length} phiếu</b> · {teams.some(t=>t.total)?'Còn thiếu '+missing+' phiếu theo từng mẫu':'Chưa thiết lập chỉ tiêu kỳ này'}</p>
 {compare&&<small>Thanh xám là chỉ tiêu, thanh màu là số đã thực hiện.</small>}
 {teams.map(t=><details key={t.name}><summary><Meter115 label={t.name+' · '+t.list.length+' phiếu ▾'} n={t.total?t.n:t.list.length} total={t.total} compare={compare}/></summary>
 {t.goals.map(g=><Meter115 key={g.code} label={g.name||g.code} n={g.n} total={Number(g.quota)} compare={compare}/>)}
 <small>{[...new Set(t.list.map(r=>r.supervisor).filter(Boolean))].join(' · ')}</small>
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
 <h4>{showChecks?'Tỷ lệ phiếu đạt theo tổ':'Vi phạm theo tổ'}</h4>
 {!groups.size&&<p>Chưa có dữ liệu trong kỳ.</p>}
 {[...groups.values()].map(({name,checks,errors})=>{
 const {passed,failed,unknown,rate,criteria,applied}=summarizeQuality115(checks)
 const color=rate===null?'#8796a6':rate>=90?'#198450':rate>=80?'#cc8308':'#bd3b2a'
 const pending=errors.filter(x=>['Chưa xử lý','Đang xử lý'].includes(x.status)).length
 return <details key={name}><summary>
 <span className="qname">{name} {showChecks&&<em>(n={checks.length})</em>} {unknown>0&&<small> · {unknown} chưa xếp loại</small>} {showIssues&&<span className={pending?'qalert':''}><small> · {errors.length} vi phạm{pending?' · '+pending+' còn tồn':''}</small></span>}
 {showChecks&&<span className="qtrack"><i style={{width:(rate??0)+'%',background:color}}/></span>}</span>
 <span className="qrate" style={{color}}>{showChecks?(rate===null?'—':pct(rate)):pending+' tồn'}</span></summary>
 <div className="qdetail">{showChecks&&<><strong>{passed} đạt · {failed} chưa đạt · {unknown} chưa xếp loại</strong><p>Tiêu chí đạt {criteria}/{applied} · {applied?pct(100*criteria/applied):'—'}</p>{!!checks.length&&<MonthlyBreakdown kind="Giám sát" rows={checks} period={period}/>}</>}
 {showIssues&&errors.length>0&&<MonthlyBreakdown kind="Vi phạm" rows={errors} period={period}/>}</div></details>
 })}
 {showChecks&&<div className="qnote">n là tổng phiếu. Tỷ lệ đạt = số phiếu từ mức C trở lên / số phiếu đã xếp loại. Màu đỏ dưới 80% · Vàng 80–dưới 90% · Xanh từ 90% · Xám khi chưa có phiếu xếp loại. Bấm tên tổ để xem chi tiết.</div>}
 </div>
}
