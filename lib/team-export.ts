import type Pptx from 'pptxgenjs'
import {sectionSlide,tablePages} from './slide-design'
import {units,type Packet} from './team-script'
export function teamSlides(deck:Pptx,data:Packet,period:string,next:()=>number){
 const scope=data.label||units[data.team as keyof typeof units]||data.team
 let count=0
 for(const b of data.blocks){
  tablePages(deck,b.title,scope,period,b.columns,b.rows.map(r=>r.map(String)),next)
  if(b.chart)for(let i=0;i<b.rows.length;i+=9){
   const page=sectionSlide(deck,b.title,scope,period,next()),r=b.rows.slice(i,i+9)
   page.addChart(b.chart==='line'?deck.ChartType.line:deck.ChartType.bar,[{name:b.columns[1],labels:r.map(a=>String(a[0])),values:r.map(a=>Number(a[1]))}],{x:.8,y:2.22,w:11.7,h:4.28,barDir:'col',chartColors:['155CC0'],showValue:true,showLegend:true,legendPos:'b',catAxisLabelFontSize:11})
   count++
  }
  const slide=sectionSlide(deck,b.title,scope,period,next())
  ;['Kết luận & phân tích','Hướng khắc phục'].forEach((label,i)=>{
   slide.addText(label,{x:.8,y:2.15+i*2.26,w:11.7,h:.4,bold:true,color:i?'087D75':'1254A1',fontSize:17})
   slide.addText(i?b.action:b.analysis,{x:.8,y:2.58+i*2.26,w:11.7,h:1.68,margin:.14,fill:{color:i?'EAF9F6':'EEF5FE'},color:'12395C',fontSize:16,fit:'shrink',valign:'top'})
  })
 }
 return count
}
