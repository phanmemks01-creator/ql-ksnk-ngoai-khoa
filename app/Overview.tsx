'use client'
import {useEffect,useState,type ReactNode} from 'react'
import dynamic from 'next/dynamic'
import {QueryClient,QueryClientProvider,useQuery,useQueryClient} from '@tanstack/react-query'
import {ArrowUpRight,RotateCw,SlidersHorizontal,CalendarDays} from 'lucide-react'
import {useWorkFeed,HomeWorkInbox,type Item} from './WorkBoard'
import {isWorkEnded} from '../lib/work-warning-policy'
import {defaultMenu,type MenuItem,type MenuKey} from '../lib/menu'
import {useTodayOptions,TodayOptions} from './Today115'
const Reports=dynamic(()=>import('./DynamicReports').then(m=>m.DynamicPanel),{ssr:false})
const Detail=dynamic(()=>import('./components/MonthlyBreakdown'),{ssr:false})
type Row=Record<string,any>
type Key=Exclude<MenuKey,'home'>
type Props={name?:string;manager:boolean;alerts?:Row[];alertError?:string;menu?:MenuItem[];onOpen:(k:any)=>void;sample?:Item[]}
const date=(s='')=>String(s||'').replace(/^(\d\d)\/(\d\d)\/(\d{4}).*/,'$3-$2-$1').slice(0,10)
const fmt=(s:string)=>s?s.split('-').reverse().join('/'):'Chưa đặt hạn'
const today=()=>new Date(Date.now()+25200000).toISOString().slice(0,10)
const move=(s:string,n:number)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10)
const due=(x:Item)=>date(x.deadline||x.due)
const done=(x:Item)=>isWorkEnded(x.status||'')
const phase=(x:Item)=>done(x)?1:/^(mới|chưa|chờ nhận)/i.test(x.status||'Mới')?3:2
const assigned=(x:Item,id:string)=>x.performers?.length?x.performers.includes(id):x.owner_id===id
const percent=(a:number,b:number)=>b?(a*100/b).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'
const sum=(a:Row[],k:string)=>a.reduce((v,r)=>v+(Number(r[k])||0),0)
const titles:Record<string,string>={chief:'Điều hành toàn khoa',head_nurse:'Điều hành toàn khoa',deputy:'Hoạt động phụ trách',team:'Điều hành tổ',staff:'Công việc của tôi'}
async function get(key:string,signal:AbortSignal){
 const r=await fetch('/api/modules?dashboard=1&module='+key,{signal,cache:'no-store'})
 if(!r.ok)throw Error(r.status===403?'Ngoài phạm vi được cấp quyền':'Chưa tải được dữ liệu')
 const data=await r.json()
 if(data.canViewChecklistHistory===false)throw Error('Chưa có quyền xem lịch sử giám sát')
 return data
}
export default function Overview(p:Props){
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,staleTime:90000,refetchOnWindowFocus:false}}}))
 return <QueryClientProvider client={client}><Desk {...p}/></QueryClientProvider>
}
function Desk({manager,menu=defaultMenu,name,alerts,alertError,onOpen,sample}:Props){
 const feed=useWorkFeed(),who=sample?'demo':feed.who,client=useQueryClient()
 const [day,setDay]=useState(today),[unit,setUnit]=useState(''),[person,setPerson]=useState(''),[panel,setPanel]=useState(''),[limit,setLimit]=useState(8)
 const [period,pick]=useState('Tháng này'),[from,setFrom]=useState(day.slice(0,8)+'01'),[to,setTo]=useState(day)
 const [kpiOpen,setKpiOpen]=useState(false)
 const [month,setMonth]=useState(''),[expanded,show]=useState(''),[reports,setReports]=useState(false),[state,setState]=useState(0)
 const [hidden,hide]=useState<string[]>([]),[key,setKey]=useState(''),[sort,reorder]=useState<string[]>([])
 const {options}=useTodayOptions()
 const storage='home.menu.2.'+who
 useEffect(()=>{if(!who)return
  try{const p=JSON.parse(localStorage.getItem(storage)||'{}');hide(p.hidden||[]);reorder(p.sort||[])}catch{}
  setKey(storage)
 },[storage,who])
 useEffect(()=>{if(key===storage)try{localStorage.setItem(key,JSON.stringify({hidden,sort}))}catch{}},[storage,key,hidden,sort])
 useEffect(()=>{
  const tick=()=>setDay(today()),timer=setInterval(tick,60000)
  let pending=0
  const sync=()=>{if(!pending&&!document.hidden)pending=window.setTimeout(()=>{pending=0;void client.invalidateQueries({queryKey:['live']})},12000)}
  document.addEventListener('visibilitychange',tick);window.addEventListener('ksnk-live',sync)
  return ()=>{clearInterval(timer);clearTimeout(pending);document.removeEventListener('visibilitychange',tick);window.removeEventListener('ksnk-live',sync)}
 },[client])
 const meta=useQuery({queryKey:['permissions',who],enabled:!!who&&!sample,queryFn:({signal})=>get('dashboardMenu',signal)})
 const permissions=meta.data?.permissions||{},role=meta.data?.role||(manager?'chief':feed.team?'team':'staff')
 const allowed=(k:string)=>sample?true:k==='settings'?manager:!!permissions[k]?.view&&permissions[k].view!=='none'
 const team=(manager||feed.team||role==='team'||role==='deputy')&&(sample||['team','hospital'].includes(permissions.tasks?.view))
 const id=team?person:who
 const title=(k:string)=>menu.find(m=>m.key===k)?.label||k
 const modules=menu.filter(m=>m.key!=='home'&&allowed(m.key))
 const order=(k:string)=>sort.includes(k)?sort.indexOf(k):sort.length+menu.findIndex(m=>m.key===k)
 const sections=modules.filter(m=>!['reports','settings'].includes(m.key)).sort((a,b)=>order(a.key)-order(b.key))
 const enabled=(k:string)=>!!who&&!sample&&allowed(k)&&!hidden.includes(k)
 const first=day.slice(0,8)+'01',last=move(move(first,32).slice(0,8)+'01',-1),monday=move(day,-((new Date(day).getUTCDay()+6)%7))
 const q=day.slice(0,5)+String(Math.floor((+day.slice(5,7)-1)/3)*3+1).padStart(2,'0')+'-01'
 const periods:Record<string,string[]>={'Hôm nay':[day,day],'Tuần này':[monday,move(monday,6)],'Tháng này':[first,last],'Quý này':[q,move(move(q,95).slice(0,8)+'01',-1)],'Năm nay':[day.slice(0,4)+'-01-01',day.slice(0,4)+'-12-31'],'Trong khoảng':[from,to],'Tất cả':['','']}
 const [a,b]=periods[period],valid=period==='Tất cả'||!!a&&!!b&&a<=b
 const start=(month||day.slice(0,7))+'-01',end=start===first?day:move(move(start,32).slice(0,8)+'01',-1)
 const members:Row[]=meta.data?.members||[],codes=new Map(Object.entries(feed.codes).filter(([,value])=>value).map(([k,v])=>[v,k]))
 const all=sample||feed.rows.map(r=>r.item)
 const tasks=allowed('tasks')?all.filter(x=>x.kind==='task'&&!/^hủy$/i.test(x.status||'')):[]
 const units=[...new Set([...members.map(m=>m.department),...tasks.map(x=>x.dept),...(meta.data?.departments||[])].filter(Boolean))] as string[]
 const roster=[...new Set([...members.filter(s=>!unit||s.department===unit).map(s=>codes.get(s.id)),...tasks.filter(x=>!unit||x.dept===unit).flatMap(x=>x.performers||[])].filter((k):k is string=>!!k))]
 const useRows=(k:string,params:string,run:boolean)=>useQuery<Row[]>({queryKey:['live',who,k,params],enabled:run&&!sample,queryFn:async({signal})=>{
  const data=await get(k+params,signal)
  if(!Array.isArray(data.rows))throw Error('Dữ liệu không hợp lệ')
  return data.rows
 }})
 const dep=unit?'&department='+encodeURIComponent(unit):''
 const checks=useRows('checklists','&checklistMode=headers&from='+start+'&to='+end+dep,(enabled('checklists')&&options.alerts||reports)&&allowed('checklists'))
 const errors=useRows('violations','&to='+day+dep,enabled('violations'))
 const plans=useRows('plans','&from='+day+'&to='+day+dep,enabled('plans'))
 const kpis=useRows('kpi','&from='+start+'&to='+move(move(start,32).slice(0,8)+'01',-1)+dep,kpiOpen&&enabled('kpi'))
 const meetings=useQuery<Row[]>({queryKey:['live',who,'meeting',day],enabled:!!who&&!sample&&options.meetings,queryFn:async({signal})=>{
 const r=await fetch('/api/resources',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'todayMeetings',who})})
 if(!r.ok)throw Error('Chưa tải được lịch họp')
 const list=await r.json();if(!Array.isArray(list))throw Error('Chưa tải được lịch họp');return list
 }})
 const context=tasks.filter(x=>(!unit||x.dept===unit)&&(!id||assigned(x,id)))
 const late=(x:Item)=>!!due(x)&&due(x)<day&&!done(x)
 const urgent=(x:Item)=>!done(x)&&/cao|khẩn|gấp|trọng điểm/i.test(x.priority||'')
 const now=context.filter(x=>!done(x)&&(late(x)||due(x)===day||date(x.assigned)===day||!!date(x.start||x.assigned)&&date(x.start||x.assigned)<=day&&due(x)>=day)).sort((x,y)=>Number(late(y))-Number(late(x))||Number(urgent(y))-Number(urgent(x))||due(x).localeCompare(due(y)))
 const scope=context.filter(x=>valid&&(!a||due(x)>=a&&due(x)<=b)&&(!state||phase(x)===state))
 const reminders=allowed('reminders')?all.filter(x=>x.kind==='reminder'&&assigned(x,who)&&!done(x)&&!x.daily_done_today&&(!x.due||date(x.due)<=day)):[]
 const states=['Tổng việc','Hoàn thành','Đang làm','Chưa bắt đầu']
 const focus:Record<string,Item[]>={
 'Quá hạn':context.filter(late),'Đến hạn hôm nay':context.filter(x=>!done(x)&&due(x)===day),
 [feed.review?'Chờ phê duyệt':'Đang chờ duyệt']:context.filter(x=>!done(x)&&x.waiting),
 'Ưu tiên cao':context.filter(urgent),'Hạn trong 3 ngày tới':context.filter(x=>!done(x)&&due(x)>day&&due(x)<=move(day,3))}
 const sets:Record<string,Item[]>={...focus,'Việc hôm nay':now,'Nhắc việc của tôi':reminders,'Chưa đặt hạn':context.filter(x=>!done(x)&&!due(x)),'Mới giao · 7 ngày':context.filter(x=>date(x.assigned)>=move(day,-6)&&date(x.assigned)<=day)}
 states.forEach((k,i)=>sets[k]=scope.filter(x=>!i||phase(x)===i))
 const series=new Map<string,Item[]>()
 for(const x of scope){const d=due(x);if(!d)continue
 const grain=period==='Tất cả'?d.slice(0,4):(a&&b&&Date.parse(b)-Date.parse(a)>91*86400000)?d.slice(0,7):d
 if(!series.has(grain))series.set(grain,[])
 series.get(grain)!.push(x)}
 const points=[...series.keys()].sort().map(d=>{const rows=series.get(d)!,label=d.length===10?fmt(d):d.split('-').reverse().join('/'),k='Hạn '+label;sets[k]=rows;return {k,label,total:rows.length,complete:rows.filter(done).length}})
 const peak=Math.max(1,...points.map(p=>p.total))
 const current=sets[panel]||[]
 const view=(k:string)=>{setPanel(k);setLimit(8);requestAnimationFrame(()=>document.getElementById('ks-detail')?.scrollIntoView({block:'nearest'}))}
 const reset=()=>{setPanel('');setLimit(8);setReports(false)}
 const list=(rows:Item[],max:number)=><div className="ks-list">{rows.slice(0,max).map(x=><button key={x.id} onClick={()=>feed.open(x.id)}><span><strong>{x.title}</strong><small>{[x.dept,x.performers?.map(v=>feed.names[v]).filter(Boolean).join(', '),x.status].filter(Boolean).join(' · ')}</small></span><time className={late(x)?'ks-red':''}>{fmt(due(x))}</time></button>)}{!rows.length&&<p>Không có việc trong nhóm này.</p>}</div>
 const scoped=(rows:Row[]=[])=>rows.filter(r=>(!unit||r.department===unit)&&(!id||!!feed.codes[id]&&r.staffId===feed.codes[id]))
 const forms=scoped(checks.data).filter(r=>r.date>=start&&r.date<=end),bad=scoped(errors.data),unresolved=bad.filter(r=>['Chưa xử lý','Đang xử lý'].includes(r.status)),scores=scoped(kpis.data)
 const perf=(rows:Row[])=>percent(sum(rows,'pass'),sum(rows,'applied'))
 const people=members.filter(m=>(!unit||m.department===unit)&&(!id||m.id===feed.codes[id]))
 const selectMonth=<input aria-label="Tháng giám sát và KPI" type="month" max={day.slice(0,7)} value={start.slice(0,7)} onChange={e=>{setReports(false);setMonth(e.target.value<=day.slice(0,7)?e.target.value:'')}}/>
 const stat=(label:string,value:ReactNode,action:()=>void)=><button key={label} onClick={action}><small>{label}</small><b>{value}</b></button>
 const showRows=(k:string)=>show(expanded===k?'':k)
 const status=(r:{isPending:boolean;isError:boolean;error:Error|null},body:ReactNode)=>r.isError?<p role="alert">{r.error?.message}</p>:r.isPending?<p>Đang tải…</p>:body
 const linked=!!id&&!feed.codes[id]&&!sample
 const groups=manager&&!unit?units.map(u=>({label:u,filter:(x:Item)=>x.dept===u,click:()=>{setUnit(u);reset()}})):roster.map(v=>({label:feed.names[v]||'Nhân viên',filter:(x:Item)=>assigned(x,v),click:()=>{setPerson(v);reset()}}))
 const blocks:Partial<Record<Key,ReactNode>>={}
 blocks.tasks=<>
 <div className="ks-tools"><select aria-label="Kỳ giao việc" value={period} onChange={e=>{pick(e.target.value);reset()}}>{Object.keys(periods).map(k=><option key={k}>{k}</option>)}</select>
 {period==='Trong khoảng'&&<><input type="date" aria-label="Từ ngày" value={from} onChange={e=>{setFrom(e.target.value);reset()}}/><input aria-label="Đến ngày" type="date" value={to} onChange={e=>{setTo(e.target.value);reset()}}/></>}
 <select aria-label="Trạng thái" value={state} onChange={e=>{setState(+e.target.value);reset()}}>{states.map((k,i)=><option key={i} value={i}>{i?k:'Mọi trạng thái'}</option>)}</select>
 <small>{!valid?'Khoảng ngày chưa hợp lệ':a?'Theo hạn từ '+fmt(a)+' đến '+fmt(b):'Kể cả việc chưa có hạn'}</small></div>
 {valid&&<><div className="ks-stats">{states.map(k=>stat(k,sets[k].length,()=>view(k)))}</div>
 <div className="ks-line"><strong>Tiến độ hoàn thành</strong><b>{percent(sets[states[1]].length,scope.length)}</b></div>
 <div className="ks-track">{states.slice(1).map((k,i)=><button aria-label={k} onClick={()=>view(k)} key={k} style={{width:(100*sets[k].length/(scope.length||1))+'%',background:['#0b9974','#ed9224','#aebfd3'][i]}}/>)}</div>
 {points.length>1&&<figure style={{margin:'20px 0'}}><figcaption>Khối lượng theo hạn · <b style={{color:'#09896b'}}>Hoàn thành</b> / <b style={{color:'#3378d1'}}>Còn lại</b></figcaption><div style={{display:'flex',overflowX:'auto',gap:5,padding:'10px 0'}}>{points.map(p=><button key={p.k} style={{flex:'1 0 55px',maxWidth:110,padding:0}} title={p.k+' · '+p.complete+'/'+p.total} onClick={()=>view(p.k)}><small>{p.total}</small><span style={{height:110,display:'flex',flexDirection:'column',justifyContent:'end',maxWidth:34,margin:'4px auto',overflow:'hidden'}}><span style={{background:'#3378d1',height:(p.total-p.complete)*100/peak+'%'}}/><span style={{background:'#099c78',height:p.complete*100/peak+'%'}}/></span><small>{p.label.length===10?p.label.slice(0,5):p.label}</small></button>)}</div></figure>}
 {team&&!id&&groups.length>0&&<div className="ks-scroll"><table><thead><tr><th>{manager&&!unit?'Bộ phận':'Nhân viên'}</th><th>Tổng</th><th>Hoàn thành</th><th>Đang làm</th><th>Chưa làm</th><th>Quá hạn hiện tại</th><th>Tiến độ</th></tr></thead>
 <tbody>{groups.map((g,i)=>{const rows=scope.filter(g.filter),n=rows.filter(done).length;return <tr key={i}><td><button onClick={g.click}>{g.label} ↗</button></td><td>{rows.length}</td>{[1,2,3].map(s=><td key={s}>{rows.filter(x=>phase(x)===s).length}</td>)}<td className="ks-red">{focus['Quá hạn'].filter(g.filter).length}</td><td>{rows.length?<><progress max={rows.length} value={n}/> {percent(n,rows.length)}</>:'Chưa có việc'}</td></tr>})}</tbody></table></div>}</>}
 <div className="ks-tools">{['Chưa đặt hạn','Mới giao · 7 ngày'].map(k=><button key={k} onClick={()=>view(k)}>{k} · {sets[k].length}</button>)}</div></>
 blocks.reminders=<><p>Cá nhân tôi · Đến ngày nhắc hoặc chưa đặt ngày</p>{list(reminders,4)}{reminders.length>4&&<button onClick={()=>view('Nhắc việc của tôi')}>Xem {reminders.length} nhắc việc</button>}</>
 blocks.violations=status(errors,linked?<p>Chưa liên kết mã nhân viên.</p>:<><div className="ks-stats">{stat('Phát sinh tháng này',bad.filter(x=>x.date>=first&&x.date<=day).length,()=>onOpen('violations'))}{stat('Chưa xử lý',unresolved.filter(x=>x.status==='Chưa xử lý').length,()=>showRows('violations'))}{stat('Đang xử lý',unresolved.filter(x=>x.status==='Đang xử lý').length,()=>showRows('violations'))}</div>
 <p>Vi phạm còn tồn tính đến {fmt(day)}, gồm cả các tháng trước.</p>
 {expanded==='violations'&&unresolved.map((r,i)=><p key={i}>{fmt(r.date)} · {r.errorName} · {r.status}</p>)}</>)
 const active=(plans.data||[]).filter(r=>(!id||!team||!!feed.names[id]&&String(r.owner||'').split(/[,;\n]/).some((v:string)=>v.trim()===feed.names[id]))&&(!r.fromDate||r.fromDate<=day)&&(!r.toDate||r.toDate>=day))
 blocks.plans=status(plans,<><small>Áp dụng hôm nay · {unit||'Phạm vi được cấp quyền'}</small>{active.slice(0,expanded==='plans'?active.length:4).map((x,i)=><p className="ks-line" key={i}><strong>{x.content}</strong><small>{x.type} · {fmt(x.toDate)} · {x.status}</small></p>)}{!active.length&&<p>Chưa có kế hoạch áp dụng hôm nay.</p>}{active.length>4&&<button onClick={()=>showRows('plans')}>{expanded==='plans'?'Thu gọn':'Xem thêm'}</button>}</>)
 blocks.checklists=<>{selectMonth}{status(checks,linked?<p>Chưa liên kết mã nhân viên.</p>:<>
 <p>{fmt(start)} – {fmt(end)} · {id?'Theo nhân viên được đánh giá':unit||'Phạm vi được cấp quyền'}</p>
 <div className="ks-stats">{[ ['Tổng phiếu',forms.length],['Tỷ lệ đạt',perf(forms)],['Tiêu chí chưa đạt',sum(forms,'fail')],...(start===first?[['Phiếu hôm nay',forms.filter(x=>x.date===day).length]]:[])].map(([k,v])=>stat(String(k),v,()=>showRows('checks')))}</div>
 {!id&&<div className="ks-scroll"><table><thead><tr><th>Bộ phận</th><th>Phiếu</th><th>Tỷ lệ đạt</th><th>Tiêu chí chưa đạt</th></tr></thead><tbody>{[...new Set(forms.map(x=>x.department))].map(d=>{const r=forms.filter(x=>x.department===d);return <tr key={d||'-'}><td>{d||'Chưa gắn tổ'}</td><td>{r.length}</td><td>{perf(r)}</td><td>{sum(r,'fail')}</td></tr>})}</tbody></table></div>}
 <button onClick={()=>showRows('checks')}>{expanded==='checks'?'Thu gọn':'Phân tích theo mẫu phiếu'}</button>
 {expanded==='checks'&&<Detail rows={forms} period={start.slice(0,7)} kind="Giám sát"/>}</>)}</>
 blocks.staff=<>{people.length?<><div className="ks-stats">{stat('Đang làm việc',people.length,()=>onOpen('staff'))}{allowed('tasks')&&stat('Chưa có việc đang mở',people.filter(s=>codes.has(s.id)&&!context.some(x=>assigned(x,codes.get(s.id)!)&&!done(x))).length,()=>showRows('staff'))}{stat('Hợp đồng hết hạn trong 30 ngày',people.filter(x=>x.contractEndDate>=day&&x.contractEndDate<=move(day,30)).length,()=>onOpen('staff'))}</div>
 {expanded==='staff'&&people.filter(s=>codes.has(s.id)&&!context.some(x=>assigned(x,codes.get(s.id)!)&&!done(x))).map(s=><p key={s.id}>{s.name} · {s.department}</p>)}</>:<p>Xem hồ sơ và thông tin hợp đồng theo quyền.</p>}</>
 blocks.kpi=!kpiOpen?<button onClick={()=>setKpiOpen(true)}>Xem kết quả KPI theo tháng →</button>:<>{selectMonth}<p>Điểm tạm tính theo quy tắc của phân hệ KPI, bao gồm điểm gốc.</p>{status(kpis,linked?<p>Chưa liên kết mã nhân viên.</p>:scores.length?<div className="ks-scroll"><table><thead><tr><th>Nhân viên</th><th>Điểm KPI</th><th>Xếp loại</th></tr></thead><tbody>{scores.map((r,i)=><tr key={i}><td>{r.name}</td><td>{r.total??'Chưa đánh giá'}</td><td>{r.ranking||'—'}</td></tr>)}</tbody></table></div>:<p>Chưa có kết quả trong tháng này.</p>)}</>
 if(!sample&&(feed.error||meta.isError||!feed.ready||meta.isPending))return <section className="ks-card" role="status">{feed.error||meta.error?.message||'Đang tải tổng quan…'}{(feed.error||meta.isError)&&<button onClick={()=>{feed.refresh();void meta.refetch()}}>Thử lại</button>}</section>
 return <main className="ks-desk">
 <header className="ks-head"><div><small>{name||feed.names[who]} · {fmt(day)}</small><h1>{id===who?'Công việc của tôi':id?feed.names[id]:unit||titles[role]||'Tổng quan'}</h1></div>
 <div className="ks-tools">{team&&<><button aria-pressed={!unit&&!id} onClick={()=>{setUnit('');setPerson('');reset()}}>{manager?'Toàn khoa':'Tổ phụ trách'}</button>
 <button aria-pressed={id===who} onClick={()=>{setUnit('');setPerson(who);reset()}}>Cá nhân tôi</button>
 <select value={unit} aria-label="Bộ phận" onChange={e=>{setUnit(e.target.value);setPerson('');reset()}}><option value="">Tất cả tổ được xem</option>{units.map(u=><option key={u}>{u}</option>)}</select>
 <select value={person} aria-label="Nhân viên" onChange={e=>{setPerson(e.target.value);reset()}}><option value="">Tất cả nhân viên</option>{[...new Set([...roster,who])].map(v=><option key={v} value={v}>{feed.names[v]||'Cá nhân tôi'}</option>)}</select></>}
 <button aria-label="Làm mới" onClick={()=>{feed.refresh();void client.invalidateQueries()}}><RotateCw size={16}/></button><button aria-label="Bố cục" onClick={()=>showRows('prefs')}><SlidersHorizontal size={16}/></button></div></header>
 {expanded==='prefs'&&<section className="ks-card"><h2>Bố cục của tôi</h2>{sections.map((s,i)=><div className="ks-line" key={s.key}><label><input type="checkbox" checked={!hidden.includes(s.key)} onChange={()=>hide(hidden.includes(s.key)?hidden.filter(k=>k!==s.key):[...hidden,s.key])}/> {s.label}</label><button disabled={!i} onClick={()=>{const v=sections.map(x=>x.key);[v[i],v[i-1]]=[v[i-1],v[i]];reorder(v)}}>↑ Đưa lên</button></div>)}<button onClick={()=>{hide([]);reorder([])}}>Khôi phục theo menu</button><TodayOptions/></section>}
 <div className="ks-jump">{modules.map(m=><button key={m.key} onClick={()=>onOpen(m.key)}>{m.label}<ArrowUpRight size={13}/></button>)}</div>
 {allowed('alerts')&&<button className="ks-alert" onClick={()=>onOpen('alerts')}><strong>{alertError||(!alerts?'Đang tải cảnh báo…':alerts.length+' cảnh báo cần xử lý · '+alerts.filter(x=>!x.isRead).length+' chưa đọc')}</strong> Cảnh báo của tài khoản ↗</button>}
 {allowed('tasks')&&<section><h2>Cần xử lý ngay</h2><div className="ks-focus">{Object.entries(focus).map(([k,v])=><button key={k} aria-pressed={panel===k} onClick={()=>view(k)}><span>{k}</span><b>{v.length}</b><ArrowUpRight size={18}/></button>)}</div></section>}
 {panel&&<section className="ks-card" id="ks-detail"><div className="ks-line"><h2>{panel} · {current.length}</h2><button onClick={reset}>Đóng ×</button></div>{list(current,limit)}{current.length>limit&&<button onClick={()=>setLimit(limit+20)}>Xem thêm</button>}</section>}
 <div className="ks-grid">{options.work&&allowed('tasks')&&<section className="ks-card"><div className="ks-line"><h2>Việc hôm nay</h2><button onClick={()=>view('Việc hôm nay')}>Xem cả {now.length} →</button></div>{list(now,5)}</section>}
 {options.meetings&&<section className="ks-card"><h2><CalendarDays size={18}/> Lịch họp hôm nay</h2>{status(meetings,meetings.data?.length?meetings.data.map((r,i)=><p key={i}><b>{new Date(r.starts).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'})}</b> · {r.title}</p>):<p>Không có cuộc họp hôm nay.</p>)}<a href="/ngoai-khoa?work=meeting">Mở lịch họp ↗</a></section>}
 {sections.filter(s=>!hidden.includes(s.key)&&(s.key!=='checklists'||options.alerts)).map(s=><section key={s.key} className={'ks-card '+(['tasks','checklists'].includes(s.key)?'ks-wide':'')}><div className="ks-line"><h2>{s.label}</h2><button onClick={()=>onOpen(s.key)}>Mở ↗</button></div>{blocks[s.key as Key]}</section>)}</div>
 {(allowed('tasks')||allowed('reminders'))&&<HomeWorkInbox/>}
 {allowed('reports')&&<section className="ks-card"><div className="ks-line"><h2>Hiệu suất và báo cáo riêng</h2><button onClick={()=>onOpen('reports')}>{title('reports')} ↗</button></div>
 <button onClick={()=>{if(!reports)setMonth('');setReports(!reports)}}>{reports?'Thu gọn':'Mở báo cáo theo bộ phận'}</button>
 {reports&&<Reports key={day+unit} data={{homeOnly:true,checks:start===first?checks.data?.filter(x=>x.date===day):undefined,staff:members,todayOptions:options,filters:{department:unit,from:day,to:day}}} query={'module=reports&from='+day+'&to='+day} change={()=>{}}/>}</section>}
 </main>
}
