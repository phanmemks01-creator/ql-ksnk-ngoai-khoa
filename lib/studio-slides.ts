import {type Board,labels as headers,cells,fmt,conclusion} from './team-performance'
import type Pptx from 'pptxgenjs'
import {sectionSlide} from './slide-design'
type Card={source:string;kind:string;by:number;measure:number;color:string}
type Entry={title:string;c:Card;keys:string[];now:Map<string,number>;past:Map<string,number>;i:number;total:number;previous:number}
export type SlidePlan={board?:Board;entries:Entry[];notes:string;comparison:string;active:boolean}
export function metric(c:Card,labels:string[]){
 return c.measure?(c.source==='kpi'?'Điểm KPI bình quân':labels[c.measure]):'Số lượt'
}
export const chartTitle=(c:Card,labels:string[],source:string)=>source+' · '+metric(c,labels)+' theo '+labels[c.by]
export function rollup(c:Card,rows:Record<string,unknown>[],values:Map<string,number>){
 if(c.source==='kpi'&&c.measure===2){
  const scores=rows.filter(r=>r.total!=null&&r.total!=='').map(r=>Number(r.total)).filter(Number.isFinite)
  return scores.length?Math.round(scores.reduce((a,b)=>a+b,0)*100/scores.length)/100:0
 }
 return [...values.values()].reduce((a,b)=>a+b,0)
}
const actions:Record<string,string>={
 tasks:'Đối chiếu việc chưa xong với hạn giao và xác nhận đầu mối xử lý.',
 overview:'Đối chiếu khối lượng từng tổ với số việc hoàn thành trước khi phân bổ nguồn lực.',
 staff:'Rà soát danh sách nhân sự theo tổ và chức vụ trước khi phân công.',
 kpi:'Kiểm tra từng thành phần điểm và tiếp nhận phản hồi trước khi chốt KPI.',
 plans:'Xác nhận mốc chuyển tiếp và sản phẩm cần bàn giao.',
 checks:'Đối chiếu số lượt áp dụng và tái kiểm các tiêu chí chưa đạt.',
 violations:'Xác minh biên bản, ghi biện pháp phòng ngừa và kiểm tra tái diễn.',
 issues:'Chốt người phụ trách, hạn và minh chứng cho từng tồn tại.',
 done:'Kiểm tra minh chứng hoàn thành trước khi đóng việc.',
 late:'Xác nhận nguyên nhân chậm và thống nhất hạn xử lý mới.'
}
export function chartSlides(deck:Pptx,plan:SlidePlan,scope:string,period:string,next:()=>number){
 const {entries,comparison:priorPeriod}=plan,prior=!!priorPeriod
 const section=(title:string)=>sectionSlide(deck,title,scope,period,next())
  const board=plan.board
  if(board)for(let i=0;i<board.metrics.length;i+=7){
   const group=board.metrics.slice(i,i+7),slide=section('Hiệu suất · '+board.team+' · '+(1+i/7)+'/'+Math.ceil(board.metrics.length/7))
   const rows=[headers,...group.map(m=>cells(m).map(v=>typeof v==='number'?fmt(v):v))]
   rows.forEach((r,y)=>{
    let x=.74
    r.forEach((v,j)=>{
     const w=[3.41,1.04,1.13,1.24,1.32,1.44,2.2][j]
     slide.addText(v,{x,y:2.15+y*.43,w,h:.42,fontSize:12,margin:.05,bold:!y||!j,fit:'shrink',color:y?'103562':'FFFFFF',fill:{color:!y?'12487A':y%2?'EAF3FF':'F7FAFE'}})
     x+=w
    })
   })
   slide.addText('Kết luận & phân tích · Hướng khắc phục'+(board.prior?' · Kỳ trước '+board.prior:''),{x:.75,y:5.7,w:11.8,h:.32,bold:true,fontSize:13,color:'165DAB'})
   slide.addText(conclusion(group),{x:.75,y:6.05,w:11.8,h:.73,fontSize:14,fit:'shrink',color:'133A62'})
  }
  for(const {title,c,keys,now,past,total,previous} of entries){
   for(let start=0;start<keys.length;start+=8){
    const s=section(title+(keys.length>8?' · '+(start/8+1)+'/'+Math.ceil(keys.length/8):''))
    s.addText('Kết luận & phân tích'+(prior?'   /   Kỳ trước · '+priorPeriod:''),{x:.8,y:5.36,w:11.7,h:.25,fontSize:11,bold:true,color:'1263B4'})
    const labels=keys.slice(start,start+8),values=labels.map(k=>now.get(k)||0),old=labels.map(k=>past.get(k)||0)
    const pie=!prior&&keys.length<=8&&['Tròn','Donut'].includes(c.kind)&&values.some(v=>v>0)&&values.every(v=>v>=0)
    const type=pie?(c.kind==='Tròn'?deck.ChartType.pie:deck.ChartType.doughnut):c.kind==='Đường'?deck.ChartType.line:c.kind==='Radar'&&labels.length>=3?deck.ChartType.radar:deck.ChartType.bar
    const series=[{name:'Kỳ này',labels,values},...(prior?[{name:'Kỳ trước',labels,values:old}]:[])]
    const missing=labels.some(k=>!now.has(k)||prior&&!past.has(k))
    if(missing){
     labels.forEach((k,y)=>{
      const v=[k,'Kỳ này  '+fmt(now.get(k)),'Kỳ trước  '+fmt(past.get(k))]
      v.forEach((t,j)=>s.addText(t,{x:[.8,7,9.8][j],y:2.18+y*.39,w:[6.2,2.8,2.7][j],h:.38,fontSize:13,fit:'shrink',color:'12487A',fill:{color:y%2?'FFFFFF':'EDF5FF'}}))
     })
    }else if(c.kind==='Kết hợp'){
     const avg=[...now.values()].reduce((a,b)=>a+b,0)/now.size
     s.addChart([{type:deck.ChartType.bar,data:[series[0]],options:{barDir:'col',chartColors:[c.color.slice(1)]}},{type:deck.ChartType.line,data:[prior?series[1]:{name:'Trung bình các nhóm',labels,values:labels.map(()=>avg)}],options:{chartColors:['E28625']}}],{x:.75,y:2.22,w:11.7,h:3.16,showLegend:true,legendPos:'b',catAxisLabelFontSize:11,showValue:true,dataLabelFormatCode:'0.##'} as unknown as unknown[])
    }else s.addChart(type,series,{x:.75,y:2.22,w:11.7,h:3.23,barDir:c.kind==='Cột'?'col':'bar',barGrouping:'clustered',showValue:true,showLegend:!!prior||pie,legendPos:'b',catAxisLabelFontSize:11,valAxisLabelFontSize:10,dataLabelFormatCode:'0.##',chartColors:[c.color.slice(1),'109B90','D49831','8059BE','C8536A','5382AB','24BDB3','DB723A']})
    const peak=Math.max(...values),low=Math.min(...values)
    const result=low===peak?'Các nhóm trên trang có cùng giá trị '+peak.toLocaleString('vi-VN')+'.':'Khoảng giá trị trên trang từ '+low.toLocaleString('vi-VN')+' đến '+peak.toLocaleString('vi-VN')+'.'
    const delta=prior&&now.size&&past.size?' Chênh lệch toàn chỉ số so với kỳ trước '+(total-previous).toLocaleString('vi-VN',{maximumFractionDigits:2,signDisplay:'exceptZero'})+'.':''
    const line=(missing?'Dấu — chỉ nhóm thiếu dữ liệu. Đối chiếu nguồn trước khi nhận xét.':!now.size?'Không có dữ liệu kỳ này.':peak===low?result:'Cao nhất trên trang · '+labels[values.indexOf(peak)]+' ('+peak.toLocaleString('vi-VN')+'). '+result)+delta
    s.addText(line,{x:.8,y:5.64,w:11.7,h:.42,fontSize:13,bold:true,color:'194477',fit:'shrink'})
    s.addText('Hướng khắc phục · '+actions[c.source],{x:.8,y:6.12,w:11.7,h:.66,fill:{color:'EAF3FF'},fontSize:14,color:'163E69',fit:'shrink'})
   }
  }
}
