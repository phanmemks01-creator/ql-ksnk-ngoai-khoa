import {aggregate,type Mark} from './matrix'
import type Pptx from 'pptxgenjs'
import {sectionSlide} from './slide-design'
type Form={formName?:string;formCode?:string;formCount?:number;marks?:Mark[]}
export function briefForm(form:Form,opinion=''){
 const marks=Array.isArray(form.marks)?form.marks:[]
 const counts=aggregate(marks,'form')[0]
 const {total=0,errors=0,pass=0,poor=0,missing=0,na=0}=counts||{}
 const forms=form.formCount??counts?.forms??0
 const rate=total?(100*pass/total).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'
 const problems=aggregate(marks,'criterion').filter(c=>c.errors>0).sort((a,b)=>b.errors-a.errors||b.errors/b.total-a.errors/a.total)
 const first=problems[0]
 const focus=first?first.label.slice(0,145)+' ('+first.errors+'/'+first.total+' lượt chưa đạt)':''
 const title=[form.formCode,form.formName].filter(Boolean).join(' · ')||'Bảng kiểm chưa đặt tên'
 const conclusion=!total?'Chưa đủ lượt đánh giá để kết luận.':pass+'/'+total+' lượt tiêu chí đạt ('+rate+'). '+(errors?errors+' lượt chưa đạt trên '+problems.length+' tiêu chí'+(poor?', gồm '+poor+' lượt kém':'')+'. Ưu tiên rà soát '+focus+'.':'Chưa ghi nhận lỗi trong các lượt đã đánh giá.') 
 const action=!total?'Kiểm tra phạm vi, phiếu gốc và kết quả chấm trước khi chốt báo cáo.':errors?'Tổ trưởng đối chiếu phiếu gốc, xác minh nguyên nhân và phân công khắc phục. Giám sát lại các tiêu chí chưa đạt, báo cáo minh chứng tại giao ban kế tiếp.':'Duy trì giám sát và đối chiếu kết quả ở kỳ tiếp theo.'
 const recommendation=action+(missing?' Xác minh thêm '+missing+' lượt chưa rõ kết quả.':'')
 return {title,forms,pass,total,errors,na,missing,rate,problems,conclusion,recommendation,opinion:opinion.trim()}
}
export type ChecklistBrief=ReturnType<typeof briefForm>
type Data=Record<string,any>
export function checklistBriefs(data:Data):ChecklistBrief[]{
 const f=data.filters||{}
 return (data.formMatrices||[]).map((m:Form)=>{
  const note=(data.opinions||[]).find((r:Data)=>m.formCode&&r.formCode===m.formCode&&(r.department||'')===(f.department||'')&&(r.person||'')===(f.person||'')&&r.fromDate===f.from&&r.toDate===f.to)
  return briefForm(m,String(note?.opinion||''))
 })
}
export function briefSlides(deck:Pptx,items:ChecklistBrief[],scope:string,period:string,next:()=>number){
 for(const b of items){
  const s=sectionSlide(deck,b.title,scope,period,next())
  const metrics=[['Số phiếu',b.forms],['Lượt tiêu chí hợp lệ',b.total],['Đạt',b.pass],['Không đạt và kém',b.errors],['Tỷ lệ đạt',b.rate]]
  metrics.forEach(([k,v],i)=>{
   const x=.69+2.42*i
   s.addText(String(k),{x,y:2.18,w:2.27,h:.36,fontSize:12,color:'436184',align:'center',fill:{color:'EDF5FC'}})
   s.addText(String(v),{x,y:2.54,w:2.27,h:.52,fontSize:20,bold:true,color:i===3&&b.errors?'BD3342':i===2?'15734B':'1769E0',align:'center',fill:{color:'EDF5FC'},fit:'shrink'})
  })
  ;[['Nhận xét phiếu',b.conclusion],['Kiến nghị và hướng khắc phục',b.recommendation]].forEach(([k,v],i)=>{
   const y=3.23+1.6*i
   s.addText(k,{x:.78,y,w:11.6,h:.35,fontSize:16,color:i?'067966':'144D85',bold:true})
   s.addText(v,{x:.78,y:y+.36,w:11.65,h:1.18,fontSize:15,fit:'shrink',valign:'top',color:'1B3556'})
  })
  s.addText('Không áp dụng '+b.na+'   ·   Chưa rõ kết quả '+b.missing+'   ·   Hai nhóm này được loại khỏi mẫu số.',{x:.8,y:6.51,w:11.5,h:.32,fontSize:11,color:'536F89'})
  for(let i=0;i<b.opinion.length;i+=650){
   const note=sectionSlide(deck,b.title,scope,period,next())
   note.addText('Ý kiến đã lưu của tổ trưởng',{x:.8,y:2.25,w:11.7,h:.52,bold:true,fontSize:19,color:'115A98'})
   note.addText(b.opinion.slice(i,i+650),{x:.8,y:2.88,w:11.6,h:3.78,fontSize:17,fit:'shrink',valign:'top',color:'133857'})
  }
 }
}
