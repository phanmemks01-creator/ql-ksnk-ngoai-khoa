import {aggregate,type Mark} from './matrix'
import type {Finding} from './report-actions'
type Row=Record<string,any>
export type Item={label:string;detail:string;ratio?:number;color?:string;alert?:boolean}
export type Plot={type:'bar'|'line';name:string;values:number[];labels:string[];threshold?:number}
export type Card={headline?:import('./meeting-snapshot').Snapshot;plot?:Plot;period?:string;id:string;code:string;title:string;badge:string;color?:string;summary:string;mix?:Item[];completion?:number;items:Item[];note:string;original:string;saved?:Row;region:string;empty?:boolean;layout?:Layout;rows?:Item[]}
export type Layout='bars'|'table'|'both'
export function displayCard(c:Card,layout:Layout):Card{
 if(!c.rows)return c
 const detail=c.rows.map(r=>({...r,ratio:undefined}))
 return {...c,layout,items:layout==='bars'?c.items:layout==='table'?detail:[...c.items,...detail]}
}
const pct=(v:number)=>v.toLocaleString('vi-VN',{maximumFractionDigits:1})+'%'
const tone=(rate:number)=>rate<80?'BC3D31':rate<90?'C57604':'198155'
const day=(v:string)=>String(v||'').replace(/(\d{4})-(\d\d)-(\d\d)/g,'$3/$2/$1')
const text=(x:unknown)=>String(x??'').trim()
const codes:Record<string,string>={overview:'__BRIEFING__',routine:'__ROUTINE__',sudden:'__SUDDEN__',kpi:'__TONG_THE__'}
export function makeCards(data:Row,findings:Finding[],forms:Row[],upcoming:string){
 const cards:Card[]=[], f=data.filters||{}
 const saved=(code:string)=>(data.opinions||[]).find((r:Row)=>r.formCode===code&&['department','person','from','to'].every(k=>text(r[k==='from'||k==='to'?k+'Date':k])===text(f[k])))
 const include=(item:Omit<Card,'note'|'saved'>)=>{
  const row=saved(item.code)
  cards.push({...item,saved:row,note:text(row?.opinion)||item.original})
 }
 const by:Record<string,Row[]>={tasks:data.tasks,weekly:data.weekly,monthly:data.monthly,'next-week':data.nextWeekPlan,incidents:data.incidentIssues,issues:data.otherIssues,routine:data.errorStats,sudden:data.violations,kpi:data.kpiReport?.rows,overview:data.rows}
 let added=false
 for(const finding of findings){
  const id=finding.id
  if(id==='checklists'||id==='matrix'){
   if(added)continue
   added=true
   for(const m of forms){
    const marks:Mark[]=m.marks||[], total=aggregate(marks,'form')[0]
    const areaMap=new Map<string,Mark[]>()
    for(const mark of marks){const name=mark.area?.trim()||'Chưa ghi khu vực';if(!areaMap.has(name))areaMap.set(name,[]);areaMap.get(name)!.push(mark)}
    const groups=[...areaMap].map(([name,a])=>({name,...aggregate(a,'form')[0]})).filter(x=>x.total).sort((a,b)=>a.pass/a.total-b.pass/b.total)
    const issues=aggregate(marks,'criterion').filter(x=>x.errors).sort((a,b)=>b.errors-a.errors||b.errors/b.total-a.errors/a.total)
    const rate=total?.total?100*total.pass/total.total:null
    const title=m.formName||m.formCode||'Phiếu giám sát'
    const code=m.formCode||'__FORM__'+title
    const items:Item[]=groups.map(x=>({label:x.name+' (n='+x.total+')',detail:pct(100*x.pass/x.total),ratio:x.pass/x.total,color:tone(100*x.pass/x.total)}))
    for(const x of issues)items.push({label:x.label,detail:'Chưa đạt '+pct(100*x.errors/x.total)+' · '+x.errors+'/'+x.total,alert:true})
    include({id:'form-'+code,code,region:'matrix',title,badge:rate===null?'—':pct(rate),color:rate===null?'536A85':tone(rate),
     summary:(m.formCount??total?.forms??0)+' phiếu · '+(total?.pass??0)+'/'+(total?.total??0)+' tiêu chí đạt · '+(total?.errors??0)+' chưa đạt'+' · '+groups.length+' khu vực',
     items,rows:[...groups.map(x=>({label:x.name,detail:x.pass+'/'+x.total+' đạt · '+pct(100*x.pass/x.total)})),...aggregate(marks,'criterion').map(x=>({label:'Tiêu chí · '+x.label,detail:x.total?x.pass+'/'+x.total+' đạt · '+x.errors+' lỗi':'Chưa đánh giá',alert:!!x.errors}))],original:rate===null?'Chưa đủ dữ liệu đánh giá.':issues.length?'Ưu tiên rà soát '+issues[0].label+'.':'Không ghi nhận tiêu chí chưa đạt.',empty:!marks.length&&!m.formCount})
   }
   if(!forms.length&&id==='checklists'){
    include({id,code:'__CHECKS__',region:id,title:finding.title,badge:String(data.checks?.length||0),summary:finding.result,items:[],original:finding.action})
   }
   continue
  }
  const rows=by[id]||[], s=data.summary||{}
  let details:Item[]|undefined
  let items:Item[]=[],badge=String(rows.length),summary=finding.result
  if(id==='overview'){
   badge=s.taskTotal?pct(100*s.taskDone/s.taskTotal):'—'
   summary='Hoàn thành '+(s.taskDone||0)+'/'+(s.taskTotal||0)+' công việc'
   items=[['Quá hạn',s.overdue],['Phiếu giám sát',s.checklistForms],['Vi phạm',s.violationCount],['Sự cố và tồn tại',s.issueCount]].map(([label,n])=>({label:String(label),detail:String(n??0)}))
  }else if(id==='kpi'){
   const scored=rows.filter(r=>r.total!=null&&r.total!==''&&Number.isFinite(Number(r.total)))
   const max=Math.max(100,...scored.map(r=>Number(r.total)))
   summary=scored.length?'Bình quân '+(Number(data.kpiReport?.summary?.averageScore??0)).toLocaleString('vi-VN')+' điểm · '+scored.length+' nhân viên':'Chưa có điểm'
   details=rows.map(r=>({label:[r.name,r.staffId].filter(Boolean).join(' · '),detail:'Gốc '+(r.base??'—')+' · Giao việc '+(r.taskScore??0)+' · Bảng kiểm '+(r.checklistScore??0)+' · Vi phạm '+(r.violationScore??0)+' · KPI '+(r.total??'—')+' '+(r.ranking||'')}))
   items=scored.map(r=>({label:r.name||r.staffId||'Chưa ghi tên',detail:String(r.total),ratio:Math.max(0,Number(r.total))/max,color:/^#[a-f0-9]{6}$/i.test(r.rankingColor)?r.rankingColor.slice(1):'2563EB'}))
  }else{
   const priority=(r:Row)=>r.reportOverdue?0:r.carry?1:r.reportDone?3:2
   const sorted=[...rows].sort((a,b)=>priority(a)-priority(b)||text(a.endDate||a.toDate||a.deadline||'9999').localeCompare(text(b.endDate||b.toDate||b.deadline||'9999')))
   if(id==='routine')sorted.sort((a,b)=>b.count-a.count)
   items=sorted.map(r=>({label:text(r.title||r.content||r.issue||r.errorName||r.description)||'Chưa ghi nội dung',detail:[r.assignee||r.owner||r.person,day(r.endDate||r.toDate||r.deadline||r.date),r.carry?'Chuyển tiếp':'',r.status,id==='routine'?r.count+' lượt':''].filter(Boolean).join(' · '),alert:!!r.reportOverdue}))

  }
  const mix:Item[]=[]
  if(['tasks','weekly','monthly','next-week','incidents','issues'].includes(id)){
   const counts=new Map<string,number>()
   for(const r of rows){
    const status=text(r.status)||'Chưa phân loại'
    counts.set(status,(counts.get(status)||0)+1)
   }
   for(const [label,n] of counts)mix.push({label,detail:n+' · '+pct(n*100/rows.length),ratio:n/rows.length,color:/quá hạn/i.test(label)?'BF382E':/chưa/i.test(label)?'C1790D':/hoàn thành|đã xử lý|đã khắc phục/i.test(label)?'188155':'2661B0'})
  }
  if(id==='overview'){
   const max=Math.max(1,...items.map(i=>Number(i.detail)))
   items.forEach((i,j)=>{i.ratio=Number(i.detail)/max;i.color=['BD392E','2767AB','BE7611','536DA8'][j]})
  }
  if(['routine','sudden'].includes(id)){
   const counts=new Map<string,number>()
   for(const r of rows){const label=text(r.errorName)||'Chưa phân loại';counts.set(label,(counts.get(label)||0)+(id==='routine'?Number(r.count||0):1))}
   const max=Math.max(1,...counts.values())
   items=[...counts].sort((a,b)=>b[1]-a[1]).map(([label,n])=>({label,detail:n+' lượt',ratio:n/max,color:'BE4338'}))
   summary=counts.size+' loại lỗi'
  }
  include({id,rows:details,region:id,completion:id==="overview"&&s.taskTotal?s.taskDone/s.taskTotal:undefined,mix,code:codes[id]||'__GB_'+id+'__',title:id==='next-week'?upcoming:finding.title,summary,badge,items,original:finding.action,empty:!rows.length&&id!=='overview'})
 }
 return cards
}
