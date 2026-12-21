'use client'
import {useEffect,useRef} from 'react'
import Chart from 'chart.js/auto'
import type {Metric} from '../lib/matrix'
export default function MatrixChart({rows,kind,percent,onPick}:{rows:Metric[];kind:string;percent:boolean;onPick?:(key:string)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  if(!canvas.current)return
  const horizontal=kind==='horizontal'||kind==='stack'
  const short=(s:string)=>{const max=horizontal?32:17;return s.length<=max?s:s.slice(0,max-1)+'…'}
  const labels=rows.map(r=>short(r.label)),pass=rows.map(r=>percent?r.passRate:r.pass),fail=rows.map(r=>percent?r.errorRate:r.errors)
  const donut=kind==='donut',pareto=kind==='pareto',stack=kind==='stack',line=kind==='line'||kind==='area'
  const sum=rows.reduce((s,r)=>s+r.errors,0)
  let running=0
  const chart=new Chart(canvas.current,{type:donut?'doughnut':line?'line':'bar',data:{labels:donut?['Đạt','Không đạt và Kém']:labels,datasets:donut?[{data:[rows.reduce((s,r)=>s+r.pass,0),sum],backgroundColor:['#16774e','#c53848']}]:pareto?[{type:'bar',label:'Số lỗi',data:rows.map(r=>r.errors),backgroundColor:'#c53848'},{type:'line',label:'Tích lũy (%)',data:rows.map(r=>sum?(running+=r.errors)*100/sum:null),yAxisID:'right',borderColor:'#1769e0'}]:[{label:'Đạt',data:pass,backgroundColor:kind==='area'?'#16774e33':'#16774e',borderColor:'#16774e',fill:kind==='area'},{label:'Không đạt và Kém',data:fail,backgroundColor:kind==='area'?'#c5384833':'#c53848',borderColor:'#c53848',fill:kind==='area'}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:horizontal?'y':'x',
   onClick:(_,items)=>{if(!donut&&items.length)onPick?.(rows[items[0].index].key)},
   plugins:{legend:{position:'bottom',labels:{usePointStyle:true,boxHeight:9,padding:18,color:'#1558CB'}},
    tooltip:{callbacks:{
     title:items=>donut?items[0]?.label:rows[items[0]?.dataIndex]?.label||'',
     label:c=>{if(donut)return c.label+' · '+c.formattedValue+' lượt'
      const r=rows[c.dataIndex]
      if(pareto)return c.dataset.label+' · '+c.formattedValue
      return c.dataset.label+' · '+(c.datasetIndex?r.errors:r.pass)+'/'+r.total+(percent?' ('+Number(c.raw).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%)':'')
     }
    }}},
   scales:donut?{}:pareto?{y:{beginAtZero:true,ticks:{precision:0}},right:{position:'right',min:0,max:100,grid:{drawOnChartArea:false}}}:{
    [horizontal?'y':'x']:{stacked:stack,grid:{display:false},ticks:{autoSkip:true,maxRotation:35,color:'#405675'}},
    [horizontal?'x':'y']:{stacked:stack,beginAtZero:true,max:percent?100:undefined,grid:{color:'#e4ebf4'},ticks:{callback:v=>String(v)+(percent?'%':'')}}},animation:false}})
  return ()=>chart.destroy()
 },[rows,kind,percent,onPick])
 return <div style={{height:kind==='donut'?290:Math.min(900,Math.max(295,rows.length*40+80)),position:'relative'}}><canvas ref={canvas} role="img" aria-label="Kết quả giám sát, số liệu chi tiết trong bảng"/></div>
}
