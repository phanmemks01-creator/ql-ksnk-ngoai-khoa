import type Pptx from 'pptxgenjs'
import type {ExportTable} from './export-matrix'
type Series=NonNullable<ExportTable['chart']>
export function chartPageSize(c:Series,kind?:string){
 return kind==='donut'?Math.max(1,c.labels.length):c.labels.some(label=>label.length>35)?7:12
}
export function matrixPlot(deck:Pptx,slide:Pptx.Slide,c:Series,kind:string|undefined,i:number,size:number,bounds:{x:number;y:number;w:number;h:number}){
   const labels=c.labels.slice(i,i+size)
   const opts={...bounds,showLegend:true,showTitle:false,chartColors:kind==='pareto'?['C53848','1769E0']:['16774E','C53848'],catAxisLabelFontSize:10,valAxisLabelFontSize:11}
   if(kind==='donut'){
    slide.addChart(deck.ChartType.doughnut,[{name:'Lượt chấm',labels:['Đạt','Không đạt và Kém'],values:[c.passed.reduce((a,b)=>a+b,0),c.errors.reduce((a,b)=>a+b,0)]}],opts)
    return
   }
   if(kind==='pareto'){
    const total=c.errors.reduce((a,b)=>a+b,0);let sum=c.errors.slice(0,i).reduce((a,b)=>a+b,0)
    const values=c.errors.slice(i,i+size)
    // @ts-expect-error PptxGenJS 4 accepts a two-argument combination chart at runtime.
    slide.addChart([{type:deck.ChartType.bar,options:{},data:[{name:'Số lỗi',labels,values}]},{type:deck.ChartType.line,data:[{name:'Tích lũy (%)',labels,values:values.map(v=>total?100*(sum+=v)/total:0)}],options:{secondaryValAxis:true,secondaryCatAxis:true}}],opts)
   }else{
    const type=kind==='line'?deck.ChartType.line:kind==='area'?deck.ChartType.area:deck.ChartType.bar
    slide.addChart(type,[{name:'Đạt (%)',labels,values:c.pass.slice(i,i+size)},{name:'Không đạt và kém (%)',labels,values:c.fail.slice(i,i+size)}],{...opts,barDir:kind==='horizontal'||kind==='stack'?'bar':'col',barGrouping:kind==='stack'?'stacked':'clustered',valAxisMinVal:0,valAxisMaxVal:100,valAxisLabelFormatCode:'0"%"'})
   }
}
