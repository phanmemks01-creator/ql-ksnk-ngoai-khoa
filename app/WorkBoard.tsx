'use client';
import {backgroundDelay} from '../lib/load-policy';
import {createContext,useContext,useEffect,useState} from 'react';
import {isWorkEnded,workWarningReasons,type WorkWarningType} from '../lib/work-warning-policy';

type Kind='task'|'reminder';
export type Item={completedOn?:string;reviewer?:string;reviewerName?:string;needsUpdate?:boolean;start?:string;dept?:string;priority?:string;assigned?:string;waiting?:boolean;id:string;source_row:number;lead?:string;deadline?:string;kind:Kind;title:string;note?:string;status:string;due:string;latest_message:string;mentioned:boolean;message_time:string;message_sender:string;owner_id:string;performers:string[];observers:string[];received_by?:string[];daily?:boolean;daily_done_today?:boolean};
type Row={item:Item;unread:number};
export function useWorkFeed(){return useContext(Feed);}
const labels={task:'Giao việc',reminder:'Nhắc việc'};
const Feed=createContext<{codes:Record<string,string>;review:boolean;code:string;who:string;selection:string;select:(id:string)=>void;team:boolean;canAssign:boolean;names:Record<string,string>;rows:Row[];open:(id:string)=>void;refresh:()=>void;error:string;ready:boolean}>({codes:{},review:false,code:'',who:'',selection:'',select:()=>{},team:false,canAssign:false,names:{},rows:[],open:()=>{},refresh:()=>{},error:'',ready:false});
export function WorkProvider({auxiliary,who,children,team=false,legacy=false}:{auxiliary:boolean;who:string;legacy?:boolean;team?:boolean;children:React.ReactNode}){
 const [rows,setRows]=useState<Row[]>([]),[error,setError]=useState(''),[ready,setReady]=useState(false);
 const [review,allowReview]=useState(false),[code,setCode]=useState('')
 const [canAssign,setCanAssign]=useState(false);
 const [codes,setCodes]=useState<Record<string,string>>({});
 const [names,setNames]=useState<Record<string,string>>({});
 useEffect(()=>{if(auxiliary)return;const controller=new AbortController();
  fetch('/api/connect',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'me'})})
  .then(r=>r.ok?r.json():null).then(data=>{setCode(data?.me?.staff_code||"");allowReview(Boolean(data?.me?.admin||data?.me?.can_approve_work));setCanAssign(Boolean(data?.me?.team_lead&&data.me.work_role_reviewed&&data.me.work_edit&&data.me.work_view));if(data?.people)setCodes(Object.fromEntries(data.people.map((p:{id:string;staff_code?:string})=>[p.id,p.staff_code||''])));if(data?.people)setNames(Object.fromEntries(data.people.map((p:{id:string;name:string;admin:boolean;username:string;staff_code?:string})=>[p.id,p.admin&&!p.staff_code?p.username:p.name])));}).catch(()=>{});
  return ()=>controller.abort();},[auxiliary]);
 const [revision,reload]=useState(0),[selection,select]=useState('');
 function openWork(id:string){
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))return;
  select('');
  window.dispatchEvent(new CustomEvent('ksnk-show-legacy-work',{detail:id}));
 }
 useEffect(()=>{
  if(auxiliary)return;
  let active=true,busy=false,pending=false;
  async function refresh(){
   if(document.hidden||!active)return;
   if(busy){pending=true;return}
   busy=true;
   try{
    const result:Row[]=[];
    const initial=await fetch('/api/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'workStart'})})
    if(!initial.ok)throw Error('Chưa tải được công việc.')
    const first:Record<string,Row[]>=await initial.json()
    if(!active)return
    for(const kind of ['task','reminder']){
     result.push(...first[kind])
     if(first[kind].length<80)continue
     for(let offset=80;;offset+=80){
      if(!active||document.hidden)return;
      const res=await fetch('/api/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'workRows',kind,offset})});
      if(!res.ok)throw Error('Chưa tải được tin nhắn công việc.');
      const page:Row[]=await res.json();
      if(!active)return;
      result.push(...page);if(page.length<80)break;
     }
    }
    if(active){lastSuccess=Date.now();setRows(result);setError('');setReady(true)}
   }catch(e){if(active)setError(e instanceof Error?e.message:'Lỗi kết nối')}finally{busy=false;if(active&&pending){pending=false;trigger(new Event("ksnk-live"))}}
  }
  let lastSuccess=0
  void refresh();
  let waking=0
  const trigger=(event:Event)=>{
   if((event.type==='focus'||event.type==='visibilitychange')&&Date.now()-lastSuccess<15000)return
   if(document.hidden||waking)return;waking=window.setTimeout(()=>{waking=0;void refresh()},backgroundDelay(200))};
  const onRead=(event:MessageEvent)=>{if(event.origin===location.origin&&['ksnk-work-read','ksnk-work-updated'].includes(event.data?.type))reload(x=>x+1)};
  document.addEventListener('visibilitychange',trigger);window.addEventListener('focus',trigger);window.addEventListener('ksnk-live',trigger);window.addEventListener('ksnk-work-closed',trigger);window.addEventListener('message',onRead);
  return ()=>{active=false;clearTimeout(waking);document.removeEventListener('visibilitychange',trigger);window.removeEventListener('focus',trigger);window.removeEventListener('ksnk-live',trigger);window.removeEventListener('ksnk-work-closed',trigger);window.removeEventListener('message',onRead)};
 },[revision,auxiliary]);
 useEffect(()=>{const onOpen=(event:Event)=>{const id=(event as CustomEvent<string>).detail;if(typeof id==='string')openWork(id)};window.addEventListener('ksnk-open-work-thread',onOpen);return()=>window.removeEventListener('ksnk-open-work-thread',onOpen)},[]);
 return <Feed.Provider value={{codes,review,code,who,selection,select,team,canAssign,names,rows,open:openWork,refresh:()=>reload(x=>x+1),error,ready}}>{children}</Feed.Provider>;
}
export function WorkArea({kind,children}:{kind?:Kind;children:React.ReactNode}){
 const {selection,select,open,rows,ready}=useWorkFeed();
 useEffect(()=>{
  if(!kind||!selection)return;
  const found=rows.some(row=>row.item.id===selection&&row.item.kind===kind);
  if(found){open(selection);select('')}
 },[kind,selection,rows,open,select]);
 if(!kind)return <>{children}</>;
 return <div className="work-task-area" data-work-area={kind}>
  <div className="work-task-list">{children}</div>
  {selection&&ready&&!rows.some(row=>row.item.id===selection)&&<p role="status">Tác vụ không còn trong phạm vi tài khoản.</p>}
 </div>;
}
export function WorkMessage({source,kind,compact=false}:{source:unknown;kind:Kind;compact?:boolean}){
 const {rows,open}=useContext(Feed),row=rows.find(x=>x.item.kind===kind&&String(x.item.source_row)===String(source));
 if(!row)return null;
 const value=<><b className={row.unread?(row.item.mentioned?'nk-mention':'nk-unread'):''}>{Number(row.unread)>0?(row.item.mentioned?'@ Có tin nhắc đến bạn':'Có tin nhắn mới')+' ('+row.unread+')':'Trao đổi'}</b>{row.item.latest_message?' · '+row.item.latest_message:''}</>;
 if(compact){
  if(Number(row.unread)<=0)return null;
  const label=row.item.mentioned?'@ Có tin nhắn mới':'Có tin nhắn mới';
  const lastMessageAt=row.item.message_time?new Date(row.item.message_time):null;
  const when=lastMessageAt&&!Number.isNaN(lastMessageAt.getTime())?lastMessageAt.toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
  return <button type="button" className={'nk-row-message-compact'+(row.item.mentioned?' is-mentioned':'')}
    title={row.item.latest_message||label} aria-label={label+' ('+row.unread+' tin chưa đọc) — '+row.item.title}
    onClick={e=>{e.stopPropagation();open(row.item.id)}}><span aria-hidden="true">▤</span> <span className="nk-message-unread-label">{label}</span> <b>({row.unread})</b>{when&&<time className="nk-message-time" dateTime={row.item.message_time}>{when}</time>}</button>;
 }
 return <button type="button" className="nk-row-message" onClick={e=>{e.stopPropagation();open(row.item.id)}}>{value}</button>;
}
export function HomeWorkInbox(){
 const {rows,open,names,ready,error}=useWorkFeed();
 const [kind,setKind]=useState('all'),[limit,setLimit]=useState(8);
 useEffect(()=>{const query=new URLSearchParams(location.search).get('inbox');if(query==='task'||query==='reminder')setKind(query)},[]);
 const unread=rows.filter(r=>r.unread>0).sort((a,b)=>(b.item.message_time||'').localeCompare(a.item.message_time||''));
 const visible=unread.filter(r=>kind==='all'||r.item.kind===kind);
 return <section className="panel-card nk-new-messages home-work-inbox" aria-label="Trao đổi mới" id="tin-cong-viec"><h2>Trao đổi mới trong giao việc và nhắc việc</h2><nav aria-label="Lọc tin công việc">{(['all','reminder','task'] as const).map(k=><button type="button" key={k} aria-pressed={kind===k} onClick={()=>{setKind(k);setLimit(8)}}>{k==='all'?'Tất cả':labels[k]} ({unread.filter(r=>k==='all'||r.item.kind===k).length})</button>)}</nav>
 {error?<p role="alert">{error}</p>:!ready?<p>Đang tải tin mới…</p>:!visible.length?<p>Đã đọc hết tin trong phạm vi này.</p>:visible.slice(0,limit).map(({item,unread})=><button type="button" key={item.id} onClick={()=>open(item.id)}><strong>{item.title} {item.mentioned&&<small className="nk-mention">@ Nhắc đến bạn</small>}</strong><span>{names[item.message_sender]||'Hệ thống'} · {(item.latest_message||'Tệp đính kèm').slice(0,240)}</span><small>{labels[item.kind]} · {unread} tin chưa đọc · {item.message_time&&new Date(item.message_time).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small></button>)}{visible.length>limit&&<button onClick={()=>setLimit(n=>n+8)}>Xem thêm</button>}</section>
}
export default function WorkBoard({kind,home=false,manager=false,who=''}:{kind?:Kind;home?:boolean;manager?:boolean;who?:string}){
 const {rows,open,error,ready,team,names,refresh}=useContext(Feed);
 const [employee,setEmployee]=useState(''),[mine,setMine]=useState(false);
 const [filter,setFilter]=useState<WorkWarningType|''>('');
 const [saving,setSaving]=useState(''),[actionError,setActionError]=useState('');
 const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
 const visible=rows.filter(({item:t})=>(!kind||t.kind===kind)&&
  (!employee||t.performers.includes(employee)||t.owner_id===employee)&&
  (!mine||[t.owner_id,...t.performers,...t.observers].includes(who)));
 const decorated=visible.map(row=>({...row,reasons:workWarningReasons(row,who,manager||team,today)}));
 const types:WorkWarningType[]=['Mới giao','Đến hạn hôm nay','Quá hạn','Tin chưa đọc','Nhắc hằng ngày','Đã đến ngày nhắc'];
 const items=decorated.filter(row=>filter?row.reasons.includes(filter):!home||row.reasons.length>0);
 async function acknowledge(id:string,action:'receive'|'dailyDone'){
  if(saving)return;
  setSaving(id);setActionError('');
  try{
   const res=await fetch('/api/connect',{method:'POST',cache:'no-store',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id})});
   const payload=await res.json();
   if(!res.ok||!payload.ok)throw Error(payload.error||'Không cập nhật được xác nhận.');
   refresh();
  }catch(err){setActionError(err instanceof Error?err.message:'Không cập nhật được xác nhận.')}
  finally{setSaving('')}
 }
 return <main className="content-shell"><section className="home-alerts home-alerts-first">
  <div className="home-alerts-heading"><div>
   <div className="section-title">⚠ CẢNH BÁO GIAO VIỆC &amp; NHẮC VIỆC</div>
   <p className="muted">Đã nhận việc, tin đã đọc và hoàn thành là ba trạng thái độc lập. Việc quá hạn chỉ hết cảnh báo khi được xử lý.</p>
  </div>
  {(manager||team)&&<label>Lọc theo nhân viên <select value={employee} onChange={e=>setEmployee(e.target.value)}>
   <option value="">Tất cả trong phạm vi</option>
   {[...new Set(rows.flatMap(r=>r.item.performers))].map(id=><option key={id} value={id}>{names[id]||'Thành viên'}</option>)}
  </select></label>}
  {manager&&<label>Phạm vi <select value={mine?'mine':'all'} onChange={e=>setMine(e.target.value==='mine')}>
   <option value="all">Toàn viện</option><option value="mine">Của tôi</option>
  </select></label>}</div>
  <div className="task-view-tabs">{types.map(type=><button key={type} type="button"
   className={filter===type?'active':''} aria-pressed={filter===type}
   onClick={()=>setFilter(filter===type?'':type)}>
   {type} ({decorated.filter(row=>row.reasons.includes(type)).length})
  </button>)}</div>
  {error&&<p role="alert">{error}</p>}
  {actionError&&<p role="alert" className="work-warning-error">{actionError}</p>}
  {!error&&!ready&&<p>Đang tải tác vụ…</p>}
  {ready&&!items.length&&<p>Không có tác vụ cần cảnh báo trong phạm vi này.</p>}
  <div className="alert-strip">{items.map(({item,unread,reasons})=>{
   const assigned=item.performers.includes(who);
   const unreceived=item.performers.filter(id=>!(item.received_by||[]).includes(id));
   const canReceive=assigned&&item.status==='Mới'&&unreceived.includes(who);
   const canConfirmDaily=assigned&&Boolean(item.daily)&&!item.daily_done_today&&reasons.includes('Nhắc hằng ngày');
   return <article key={item.id} className="home-alert-item">
    <button type="button" className="home-alert-card" onClick={()=>open(item.id)}>
     <b>{labels[item.kind]}</b><span>{item.title}</span>
     <small>{item.status}{item.due?' · '+item.due.split('-').reverse().join('/'):''}</small>
     <span className="work-warning-reasons">{reasons.join(' · ')}</span>
     {item.status==='Mới'&&unreceived.length>0&&<small>{unreceived.length} người chưa xác nhận nhận việc</small>}
     {Number(unread)>0&&<em>{unread} tin chưa đọc</em>}
     {item.latest_message&&<em className="home-alert-detail">{item.latest_message}</em>}
    </button>
    {(canReceive||canConfirmDaily)&&<div className="work-warning-actions">
     {canReceive&&<button type="button" disabled={saving===item.id}
      onClick={()=>void acknowledge(item.id,'receive')}>✓ Đã nhận việc</button>}
     {canConfirmDaily&&<button type="button" disabled={saving===item.id}
      onClick={()=>void acknowledge(item.id,'dailyDone')}>✓ Đã thực hiện hôm nay</button>}
    </div>}
   </article>
  })}</div>
 </section></main>;
}

export function WorkAgenda(){
 const {rows,names,open,ready,error}=useWorkFeed();
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
 const [day,setDay]=useState(today);
 const [span,setSpan]=useState(false)
 const offset=(n:number)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
 const start=offset(-30),end=offset(30)
 const timeline=rows.filter(({item})=>{const d=item.deadline||item.due;return !!d&&d>=start&&d<=end}).sort((a,b)=>(a.item.deadline||a.item.due).localeCompare(b.item.deadline||b.item.due))
 const entries=rows.filter(({item})=>item.due===day||item.deadline===day||
  (item.daily&&day>=today&&(!item.due||item.due<=day)&&!isWorkEnded(item.status)))
  .sort((a,b)=>a.item.title.localeCompare(b.item.title,'vi'));
 return <section className="panel-card">
  <div className="toolbar-line"><h3>Lịch công việc</h3>
   <label>Ngày xem <input type="date" value={day} onChange={e=>setDay(e.target.value||today)}/></label>
   <button type="button" onClick={()=>setDay(today)}>Hôm nay</button>
  </div>
  <div className="hub-tools"><button type="button" aria-pressed={!span} onClick={()=>setSpan(false)}>Theo ngày</button><button type="button" aria-pressed={span} onClick={()=>setSpan(true)}>Lịch 61 ngày</button></div>
  {span&&ready&&!error&&<div><p>Hạn công việc và ngày nhắc · {start.split('-').reverse().join('/')} – {end.split('-').reverse().join('/')}</p>
  {['Tồn trước khoảng · chưa hoàn thành','30 ngày trước','Ngày chọn','1–3 ngày sau','4–7 ngày sau','8–30 ngày sau'].map((title,i)=>{
   const list=i===0?rows.filter(({item:x})=>x.kind==='task'&&(x.deadline||x.due)&&(x.deadline||x.due)<start&&(x.deadline||x.due)<today&&!isWorkEnded(x.status)):timeline.filter(({item:x})=>{const d=x.deadline||x.due;return (d<day?1:d===day?2:d<=offset(3)?3:d<=offset(7)?4:5)===i})
   return <details key={title} open={i!==1&&i!==5} className="agendaGroup"><summary>{title} · {list.length}</summary>{list.map(({item:x})=><button key={x.id} onClick={()=>open(x.id)}><b>{(x.deadline||x.due).split('-').reverse().join('/')}</b> {x.title} · {x.status}</button>)}</details>
  })}</div>}
  {span&&ready&&!error?null:error?<p role="alert">{error}</p>:!ready?<p>Đang tải lịch…</p>:entries.length?
   <div className="table-wrap"><table><thead><tr><th>Công việc</th><th>Loại</th><th>Người thực hiện</th><th>Trạng thái</th></tr></thead>
    <tbody>{entries.map(({item})=><tr key={item.id}><td><button className="edit-btn" onClick={()=>open(item.id)}>{item.title}</button></td>
    <td>{item.daily?'Nhắc hằng ngày':labels[item.kind]}</td><td>{item.performers.map(id=>names[id]||'Thành viên').join(', ')||'—'}</td><td>{item.status}</td></tr>)}</tbody>
   </table></div>:<p>Không có công việc theo lịch ngày đã chọn.</p>}
 </section>;
}
