'use client'
import {useState} from 'react'
import {Bar,BarChart,CartesianGrid,Cell,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {ChartNoAxesCombined} from 'lucide-react'
import type { ProgressRow } from '../../lib/briefing-progress'

const series=[{key:'total',name:'Tổng giao',color:'#447be1'},{key:'done',name:'Hoàn thành',color:'#0b9c89'},{key:'overdue',name:'Quá hạn',color:'#e66053'}] as const
export default function ReportCharts({progress,total,done}:{progress:ProgressRow[];total:number;done:number}){
 const [hidden,setHidden]=useState<string[]>([])
 const remaining=Math.max(0,total-done)
 const slices=[{name:'Hoàn thành',value:done,color:'#0b9c89'},{name:'Chưa hoàn thành',value:remaining,color:'#d7e3ee'}]
 return <div className="report-charts">
  <figure>
   <figcaption>Tiến độ theo bộ phận</figcaption>
   {progress.length?<><div className="chart-legend">
    {series.map(({key,name,color})=><button type="button" key={key} aria-pressed={!hidden.includes(key)} onClick={()=>setHidden(old=>old.includes(key)?old.filter(k=>k!==key):old.length===2?old:[...old,key])}><i style={{background:color}}/>{name}</button>)}
   </div>
   <div className="bar-scroll"><div style={{height:Math.max(188,progress.length*54)}}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
     <BarChart data={progress} layout="vertical" barGap={3} margin={{top:5,right:22,bottom:0,left:0}}>
      <CartesianGrid horizontal={false} strokeDasharray="3 4" stroke="#dae4ed"/>
      <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{fill:'#61758b',fontSize:11}} height={24}/>
      <YAxis dataKey="department" type="category" tickLine={false} axisLine={false} width={105} tick={{fill:'#37516b',fontSize:11}} tickFormatter={s=>s.length>26?s.slice(0,25)+'…':s}/>
      <Tooltip cursor={{fill:'#f4f8fb'}} contentStyle={{fontSize:12,borderRadius:10}}/>
      {series.map(s=><Bar key={s.key} hide={hidden.includes(s.key)} name={s.name} dataKey={s.key} fill={s.color} radius={[0,4,4,0]} maxBarSize={9} isAnimationActive={false}/>)}
     </BarChart>
    </ResponsiveContainer>
   </div></div></>:<div className="chart-placeholder"><ChartNoAxesCombined size={33}/>Chưa có công việc theo bộ phận trong kỳ.</div>}
  </figure>
  <figure><figcaption>Tỷ lệ hoàn thành</figcaption>
   <div className="ring-plot">
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
     <PieChart><Pie data={total?slices:[{name:'Chưa có công việc',value:1}]} dataKey="value" innerRadius="72%" outerRadius="98%" startAngle={90} endAngle={-270} paddingAngle={total&&remaining&&done?2:0} stroke="none" isAnimationActive={false}>
      {(total?slices:[slices[1]]).map(s=><Cell key={s.name} fill={s.color}/>)}
     </Pie>{total>0&&<Tooltip/>}</PieChart>
    </ResponsiveContainer>
    <div><b>{total?(100*done/total).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—'}</b><small>{total?done+' / '+total+' việc':'Chưa có việc'}</small></div>
   </div>
   {slices.map(s=><div key={s.name} className="ring-label"><i style={{background:s.color}}/>{s.name}<b>{s.value}</b></div>)}
  </figure>
 </div>
}
