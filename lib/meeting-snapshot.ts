export function snapshot(tasks:Record<string,any>[],s:Record<string,any>){
 const total=tasks.length
 const done=tasks.filter(t=>t.reportDone).length
 const pending=tasks.filter(t=>!t.reportDone&&/^(mới|chưa|chờ nhận)/i.test(String(t.status||'Mới').trim())).length
 const doing=total-done-pending
 const percent=(n:number,d:number)=>d>0?(100*n/d).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'
 const count=(v:unknown)=>v!=null&&v!==''&&Number.isFinite(Number(v))?Number(v):null
 const forms=count(s.checklistForms),pass=count(s.checklistPass),applied=count(s.checklistApplied),warnings=count(s.warningErrors)
 return {total,done,doing,pending,overdue:tasks.filter(t=>t.reportOverdue).length,progress:percent(done,total),
  forms,pass,applied,warnings,rate:forms&&pass!=null&&applied&&pass<=applied?percent(pass,applied):'—'}
}
export type Snapshot=ReturnType<typeof snapshot>
