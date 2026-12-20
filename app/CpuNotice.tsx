'use client'
import {useEffect,useState} from 'react'
import './cpu-notice.css'

type State={manual:boolean;rolling:boolean;changed_at:string}
type Info=State&{rollingMs:number;dayMs:number;recorded:string|null;reference:number|null;checked:string}
const name='ksnk-cpu-notice'
export function broadcastCpu(value:unknown){
 window.dispatchEvent(new CustomEvent(name,{detail:value}))
}
async function status(body?:{manual:boolean}|{seconds:number}):Promise<Info>{
 const res=await fetch('/api/cpu-notice',{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Chưa kiểm tra được CPU.')
 return data
}
export function CpuNotice({online}:{online:boolean}){
 const [current,set]=useState<State>(),[small,shrink]=useState(false)
 useEffect(()=>{
  let stopped=false,last=0
  function update(v:State){
   if(stopped||!v?.changed_at||typeof v.manual!=='boolean'||typeof v.rolling!=='boolean')return
   set(prev=>prev&&Date.parse(prev.changed_at)>Date.parse(v.changed_at)?prev:v)
  }
  const event=(e:Event)=>update((e as CustomEvent<State>).detail)
  // Fallback for sessions without Realtime. No interval or background polling.
  const check=()=>{
   if(document.hidden||Date.now()-last<120000)return
   last=Date.now()
   status().then(update).catch(()=>{last=Date.now()-90000})
  }
  window.addEventListener(name,event)
  document.addEventListener('visibilitychange',check)
  if(!online)document.addEventListener('pointerdown',check)
  check()
  return()=>{stopped=true;window.removeEventListener(name,event);document.removeEventListener('visibilitychange',check);document.removeEventListener('pointerdown',check)}
 },[online])
 useEffect(()=>shrink(false),[current?.changed_at])
 if(!current?.manual&&!current?.rolling)return null
 return <aside className="cpu-alert" role="alert" aria-live="assertive">
 <div><strong>Cảnh báo CPU · Vui lòng tạm ngừng sử dụng</strong>
 {!small&&<p>{current.rolling?'Mức dùng ước tính 30 ngày đã đạt ít nhất 90% hạn mức CPU.':'Quản trị viên đã phát cảnh báo hạn mức CPU.'} Hãy lưu việc đang làm rồi đóng phần mềm. Chưa mở báo cáo hoặc tải thêm dữ liệu cho đến khi cảnh báo hết.</p>}</div>
 <button type="button" onClick={()=>shrink(!small)}>{small?'Chi tiết':'Thu gọn để lưu'}</button>
 </aside>
}
function duration(ms:number){
 const n=Math.trunc(ms/1000)
 return Math.floor(n/3600)+' giờ '+Math.floor(n/60)%60+' phút '+n%60+' giây'
}
const when=(v:string)=>new Date(v).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})
export function CpuSettings(){
 const [v,set]=useState<Info>(),[error,say]=useState(''),[busy,lock]=useState(false)
 const [entry,type]=useState('')
 async function run(body?:{manual:boolean}|{seconds:number}){
  lock(true);say('')
  try{
   const data=await status(body)
   if(typeof data.rollingMs!=='number')throw Error('Chỉ dành cho quản trị viên.')
   set(data);broadcastCpu(data);if(body)type('')
  }catch(e){say(String(e))}finally{lock(false)}
 }
 useEffect(()=>{void run()},[])
 function sync(){
  const match=/^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(entry.trim())
  if(!match)return say('Nhập giờ:phút:giây, ví dụ 00:16:53.')
  const seconds=Number(match[1])*3600+Number(match[2])*60+Number(match[3])
  if(confirm('Dùng '+duration(seconds*1000)+' làm mốc Vercel mới cho toàn hệ thống?'))void run({seconds})
 }
 return <section className="panel-card cpu-panel"><h2>Cảnh báo CPU Vercel</h2>
 <p>Ngưỡng cảnh báo toàn hệ thống là 90% của 4 giờ, tương đương 3 giờ 36 phút. Nhân viên vẫn lưu được công việc.</p>
 {error&&<p role="alert">{error}</p>}
 {v&&<>
 <h3>{v.manual||v.rolling?'Đang phát cảnh báo đỏ':'Chưa phát cảnh báo'} · {((v.rollingMs/14400000)*100).toLocaleString('vi-VN',{maximumFractionDigits:2})}% ước tính</h3>
 <progress aria-label="CPU ước tính" max={14400000} value={Math.min(v.rollingMs,14400000)}/>
 <p>Ước tính 30 ngày · {duration(v.rollingMs)} / 4 giờ</p>
 <p>CPU ghi nhận trong ứng dụng hôm nay · {duration(v.dayMs)} (giờ Việt Nam)</p>
 <p>Kiểm tra lúc {when(v.checked)}. {v.recorded&&v.reference!=null&&'Mốc Vercel nhập lúc '+when(v.recorded)+' là '+duration(v.reference)+'.'}</p>
 <p>Mốc nhập được cộng với thời gian CPU ước tính từ các API đã theo dõi. Sau 30 ngày mốc nhập hết hiệu lực. Số liệu có thể cao hoặc thấp hơn Vercel. Qua ngày mới không làm mới hạn mức 30 ngày.</p>
 <p><a href="https://vercel.com/phanmemks01-4181/~/usage" target="_blank" rel="noreferrer">Mở Vercel Usage</a> · Chọn Last 30 days và xem Fluid Active CPU.</p>
 <label>Mốc Vercel mới (giờ:phút:giây) <input placeholder="00:16:53" value={entry} onChange={e=>type(e.target.value)}/></label>
 <button disabled={busy||!entry.trim()} onClick={sync}>Cập nhật mốc Vercel</button>
 <button disabled={busy} onClick={()=>{if(confirm(v.manual?'Tắt cảnh báo thủ công? Cảnh báo tự động vẫn áp dụng.':'Yêu cầu tất cả nhân viên lưu và tạm ngừng sử dụng?'))void run({manual:!v.manual})}}>{v.manual?'Tắt cảnh báo thủ công':'Phát cảnh báo toàn hệ thống'}</button>
 </>}
 <button disabled={busy} onClick={()=>run()}>{busy?'Đang kiểm tra…':'Đọc lại ước tính'}</button></section>
}
