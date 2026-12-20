import {normalized} from './matrix'
import {previousPeriod} from './team-script'
export type Row=Record<string,any>
export const dayVN=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date())
export function comparison(from:string,to:string,mode:string){
 if(mode==='previous')return previousPeriod(from,to)
 function lastYear(s:string){
  const d=new Date(s),m=d.getUTCMonth()
  d.setUTCFullYear(d.getUTCFullYear()-1)
  if(d.getUTCMonth()!==m)d.setUTCDate(0)
  return d.toISOString().slice(0,10)
 }
 if(mode==='year')return {from:lastYear(from),to:lastYear(to)}
 if(mode==='elapsed'&&from.endsWith('-01')){
  const end=new Date(+new Date(from)-86400000)
  const first=end.toISOString().slice(0,8)+'01'
  if(from.slice(0,7)===to.slice(0,7))return {from:first,to:first.slice(0,8)+String(Math.min(end.getUTCDate(),Number(to.slice(-2)))).padStart(2,'0')}
 }
 const iso=(n:number)=>new Date(n).toISOString().slice(0,10)
 return {from:iso(2*Date.parse(from)-Date.parse(to)-86400000),to:iso(Date.parse(from)-86400000)}
}
export const resolved=(r:Row)=>/^(da )?(khac phuc|hoan thanh|hoan tat|xong|dong|xu ly xong)( dung han| sau han)?$/.test(normalized(r.status))
export const percent=(a:number,n:number)=>n?Math.round(a*10000/n)/100:null
export const format=(n:number|null,unit='')=>n==null?'—':n.toLocaleString('vi-VN',{maximumFractionDigits:2})+unit
export type Indicator={label:string;value:number|null;unit:string;rows:Row[];direction:number}
export function operations(d:Row,day=dayVN()){
 const tasks:Row[]=d.tasks||[],checks:Row[]=d.checks||[],plans:Row[]=d.plans||[],issues:Row[]=d.issues||[],prior:Row[]=d.carryIssues||[],old:Row[]=d.carryTasks||[]
 const open=tasks.filter(r=>!r.reportDone),done=tasks.filter(r=>r.reportDone)
 const due=new Date(Date.parse(day)+3*86400000).toISOString().slice(0,10)
 const late=tasks.filter(r=>r.reportOverdue)
 const classified=(r:Row)=>normalized(r.evalStatus||'')
 const delay=done.filter(r=>/sau han|tre han/.test(classified(r))),timely=done.filter(r=>/dung han|truoc han/.test(classified(r)))
 const kpi:Row[]=(d.kpiReport?.rows||[]).filter((r:Row)=>r.total!=null&&r.total!==''&&Number.isFinite(Number(r.total)))
 const sum=(field:string)=>checks.reduce((v,r)=>v+(Number(r[field])||0),0)
 const complete=checks.every(r=>['applied','pass','fail'].every(k=>r[k]!=null&&String(r[k]).trim()!==''&&Number.isSafeInteger(+r[k])&&+r[k]>=0)&&+r.applied===+r.pass + +r.fail)
 const applied=sum('applied'),pass=sum('pass'),fail=sum('fail')
 const closed=issues.filter(resolved),completed=plans.filter(resolved)
 const items:Indicator[]=[]
 function add(label:string,rows:Row[],direction=0,value:number|null=rows.length,unit=''){items.push({label,rows,direction,value,unit})}
 add('Công việc trong kỳ',tasks)
 add('Hoàn thành',done,1)
 add('Tỷ lệ hoàn thành',tasks,1,percent(done.length,tasks.length),'%')
 add('Quá hạn',late,-1)
 add('Phiếu giám sát',checks)
 add('Tỷ lệ đạt giám sát',checks,1,complete?percent(pass,applied):null,'%')
 add('Chờ phê duyệt',tasks.filter(r=>normalized(r.approvalStatus)==='cho phe duyet'),-1)
 add('KPI bình quân',kpi,1,kpi.length?Number((kpi.reduce((a,r)=>a+Number(r.total),0)/kpi.length).toFixed(2)):null,' đ')
 add('Đang thực hiện',open.filter(r=>/dang lam|dang thuc hien/.test(normalized(r.savedStatus||r.status))))
 add('Chưa bắt đầu',open.filter(r=>/chua bat dau|chua thuc hien/.test(normalized(r.savedStatus||r.status))))
 add('Đến hạn trong 3 ngày',open.filter(r=>r.endDate>=day&&r.endDate<=due))
 add('Xác nhận đúng hạn',timely,1)
 add('Xác nhận trễ hạn',delay,-1)
 add('Tỷ lệ đúng hạn đã xác định',timely.concat(delay),1,percent(timely.length,timely.length+delay.length),'%')
 add('Kế hoạch',plans)
 add('Hoàn thành kế hoạch',plans,1,percent(completed.length,plans.length),'%')
 add('Lượt áp dụng',checks,0,complete&&checks.length?applied:null)
 add('Vi phạm',d.violations||[],-1)
 add('Sự cố',d.incidentIssues||[],-1)
 add('Tồn tại, sự cố còn mở',issues.filter(r=>!resolved(r)),-1)
 add('Khắc phục trong nhóm phát sinh',issues,1,percent(closed.length,issues.length),'%')
 add('Tồn tại cũ chưa khắc phục',prior,-1)
 add('Việc cũ ngoài kỳ còn mở',old,-1)
 const urgent=[...prior,...issues].filter(r=>!resolved(r)&&r.deadline&&r.deadline<day)
 add('Khắc phục quá hạn',urgent,-1)
 const text=[tasks.length?'Hoàn thành '+done.length+'/'+tasks.length+' công việc ('+format(items[2].value,'%')+'), còn '+late.length+' việc quá hạn.':'Chưa ghi nhận công việc trong kỳ.',
 items[5].value!=null?'Giám sát đạt '+pass+'/'+applied+' lượt ('+format(items[5].value,'%')+').':!complete?'Thiếu số liệu hoặc số lượt chưa khớp. Cần đối chiếu phiếu.':'Chưa đủ lượt áp dụng để tính tỷ lệ giám sát.',
 prior.length+' tồn tại từ trước kỳ còn mở. '+urgent.length+' nội dung quá hạn khắc phục.'].join(' ')
 const action=urgent.length?'Tổ trưởng rà soát các tồn tại quá hạn, xác minh nguyên nhân và chốt mốc tái kiểm.':late.length||old.length?'Đối chiếu danh sách việc chậm, xác nhận người phụ trách và thời hạn tại giao ban.':fail?'Ưu tiên kiểm tra tiêu chí chưa đạt và xác nhận kết quả tái giám sát.':'Đối chiếu minh chứng và xác nhận kế hoạch kỳ tiếp theo.'
 return {items,text,action,urgent,unclassified:done.length-delay.length-timely.length}
}
export type Model=ReturnType<typeof operations>
export function scoreTable(now:Model,past?:Model){
 return now.items.map((m,i)=>{
  const p=past?.items[i]?.value??null
  const diff=m.value==null||p==null?null:Number((m.value-p).toFixed(2))
  return {cells:[m.label,format(m.value,m.unit),format(p,m.unit),diff==null?'—':(diff>0?'+':'')+format(diff,m.unit==='%'?' điểm %':m.unit)],signal:(diff||0)*m.direction}
 })
}
export function pareto(matrices:Row[]){
 const errors=new Map<string,{label:string;count:number;code:string}>()
 let total=0
 for(const f of matrices)for(const m of f.marks||[]){
  if(!['khong dat','kem'].includes(normalized(m.result)))continue
  const key=JSON.stringify([f.formCode,m.criterionId||[m.group,m.content]])
  const item=errors.get(key)||{label:m.content||m.criterionId||'Chưa ghi tiêu chí',code:f.formCode,count:0}
  item.count++;total++;errors.set(key,item)
 }
 let sum=0
 return [...errors.entries()].sort((a,b)=>b[1].count-a[1].count).map(([key,m])=>({key,...m,share:percent(m.count,total),cumulative:percent(sum+=m.count,total)}))
}
