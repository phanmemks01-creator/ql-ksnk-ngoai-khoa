'use client'
import {useState,useRef} from 'react'
import {ChecklistScoringTable} from '../LegacyDashboard'
import ScreenReportExport from '../ScreenReportExport'
import {ReportOverview} from '../components/ReportWorkspace'
import Studio from '../Studio'
import type {ThemeKey} from '../../lib/slide-design'
const data=[
 ['Vệ sinh môi trường',14,12,1,6,2],
 ['Đồ vải',10,9,0,4,1],
 ['Khử khuẩn – Tiệt khuẩn',12,9,2,5,0],
 ['Giám sát',9,8,1,4,1]
].map(([department,taskCount,completedTasks,overdueTasks,checklistCount,violationCount])=>({department:String(department),taskCount:Number(taskCount),completedTasks:Number(completedTasks),overdueTasks:Number(overdueTasks),checklistCount,violationCount}))
const photos=[
 ['Phân công khu vực','Bảng phân công ghi rõ khu vực, người phụ trách và ca làm việc.'],
 ['Sắp xếp dụng cụ','Dụng cụ được đặt đúng vị trí đã đánh dấu.'],
 ['Ghi nhận công việc','Nhật ký có thời điểm thực hiện và người xác nhận.'],
 ['Bàn giao cuối ca','Các nội dung còn tồn tại được ghi rõ trong sổ bàn giao.']
].map(([content,detail],i)=>({content,detail,criterionCode:'M'+i,result:'',note:''}))
const tasks=data.flatMap(d=>Array.from({length:d.taskCount},(_,i)=>({department:d.department,number:i+1,title:'Việc mẫu '+(i+1),status:i<d.completedTasks?'Hoàn thành':i<d.completedTasks+d.overdueTasks?'Quá hạn':'Đang làm'})))
const summary={taskTotal:45,taskDone:38,overdue:4,checklistForms:19,violationCount:4,weeklyTotal:4,monthlyTotal:2}
const progress=data.map(r=>({department:r.department,total:r.taskCount,done:r.completedTasks,overdue:r.overdueTasks}))
const period='01/12/2026 – 19/12/2026',scope='Dữ liệu mẫu · Khoa KSNK'
export default function Demo(){
 const [tab,select]=useState(0),[details,set]=useState(photos),[message,say]=useState(''),[metric,choose]=useState(''),[theme,paint]=useState<ThemeKey>('lagoon')
 const root=useRef<HTMLDivElement>(null)
 const answered=details.filter(x=>x.result).length
 return <main style={{maxWidth:1150,margin:'0 auto',padding:'12px'}}>
 <section className="nk-today"><small>BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN</small><h2>Kiểm soát nhiễm khuẩn</h2><p>Dữ liệu mẫu · Không nhập thông tin thật. Mọi kết quả chấm chỉ ở trên thiết bị đến khi tải lại trang.</p>
 <div style={{display:'flex',flexWrap:'wrap',gap:6}}>{['Phiếu giám sát','Báo cáo và PowerPoint'].map((s,i)=><button key={i} aria-pressed={tab===i} style={{flex:'1 1 140px',background:i===tab?'#fff':'#144786',color:i===tab?'#123b69':'#fff'}} onClick={()=>select(i)}>{s}</button>)}</div></section>
 {tab===0?<form className="nk-edit nk-checklists" style={{maxWidth:720,margin:'auto'}} onSubmit={e=>{
  e.preventDefault()
  e.currentTarget.classList.add('attempted')
  const index=details.findIndex(r=>!r.result||r.result==='KHÔNG ĐẠT'&&!r.note.trim())
  if(index!==-1){say('Tiêu chí '+(index+1)+(details[index].result?' cần ghi chú lỗi.':' chưa có kết quả.'));e.currentTarget.querySelector('[data-missing=true]')?.scrollIntoView({block:'center'});return}
  const pass=details.filter(x=>x.result==='ĐẠT').length,used=details.filter(x=>x.result!=='KHÔNG ÁP DỤNG').length
  say('Đã ghi nhận trên trang thử · '+(used?pass+'/'+used+' tiêu chí áp dụng đạt yêu cầu':'Không có tiêu chí áp dụng'))
 }}>
 <details className="nk-admin"><summary>Thông tin giám sát · Ca sáng</summary>Phiếu mẫu 01 · Vệ sinh môi trường · Nhân viên mẫu</details>
 <ChecklistScoringTable details={details} change={(_,v)=>{set(v);say('')}}/>
 <div className="form-actions" style={{display:'grid',gridTemplateColumns:'1fr 1fr',zIndex:5}}>
 {message&&<strong role="status" style={{gridColumn:'1/-1'}}>{message}</strong>}
 <span>{answered}/4 đã chấm</span><button type="submit">Lưu thử</button></div></form>:
 <div ref={root} className="module-stack report-screen">
 <h2>Báo cáo giao ban · {period}</h2>
 <div className="report-content"><ReportOverview summary={summary} progress={progress} metric={metric} choose={choose} showProgress>
 {['tasks','done','late'].includes(metric)&&<p>{tasks.filter(x=>metric==='tasks'||x.status===(metric==='done'?'Hoàn thành':'Quá hạn')).map(x=>x.department+' · '+x.title).join(' / ')}</p>}</ReportOverview>
 <Studio period={period} query="" scope={scope} canExport sources={{overview:{rows:data,fields:['department','taskCount','completedTasks','overdueTasks','checklistCount','violationCount'],labels:['Bộ phận','Tổng giao','Hoàn thành','Quá hạn','Phiếu','Vi phạm']},tasks:{rows:tasks,fields:['number','department','title','status'],labels:['STT','Bộ phận','Tên việc','Trạng thái']}}}/>
 <div data-report-region="overview" className="panel-card"><h3>Tiến độ từng tổ</h3>
 {progress.map(d=><p key={d.department}><b>{d.department}</b> · {d.done}/{d.total} hoàn thành · {d.overdue} quá hạn</p>)}</div></div>
 <ScreenReportExport theme={theme} setTheme={paint} progress={progress} canExport root={root} regions={[{id:'overview',label:'Tổng quan và tiến độ các tổ'}]} summary={summary} scope={scope} period={period}/>
 </div>}</main>
}
