'use client'
import {Monitor} from '../Monitor115'
import {useState} from 'react'
type Row=Record<string,string|number>
export function breakdown(kind:string,rows:Row[]){
 const groups=new Map<string,{label:string;count:number;pass:number;valid:number;items:Row[]}>()
 for(const row of rows){
  const checklist=kind==='Giám sát'
  const label=String(checklist?row.formName||row.formCode||'Chưa phân loại':row.errorName||'Chưa phân loại')
  const key=String(checklist?row.formCode||label:row.errorId||label)
  const group=groups.get(key)??{label,count:0,pass:0,valid:0,items:[] as Row[]}
  group.count++
  group.items.push(row)
  group.pass+=Number(row.pass)||0
  group.valid+=Number(row.applied)||0
  groups.set(key,group)
 }
 return [...groups].map(([key,g])=>({...g,key})).sort((a,b)=>b.count-a.count)
}
export default function MonthlyBreakdown({kind,rows,period='Tháng hiện tại'}:{kind:string;rows:Row[];period?:string}){
 const [selected,select]=useState('')
 const checks=kind==='Giám sát',kpi=kind==='KPI'
 if(checks)return <Monitor rows={rows} title={'Giám sát · '+period+' · '+rows.length+' phiếu'}/>
 const data=kpi?rows.map((r,i)=>({key:String(r.staffId||i),label:String(r.name||r.staffId||'Nhân viên'),count:Number(r.total)||0,items:[r],pass:0,valid:0})):breakdown(kind,rows)
 const max=data.reduce((v,g)=>Math.max(v,g.count),kpi?100:1)
 const detail=data.find(g=>g.key===selected)
 return <section className="month-bars" aria-label={kind+' · '+period}>
  <p>{period} · Phạm vi được cấp quyền · {rows.length} {checks?'phiếu':kpi?'nhân viên':'vi phạm'}</p>
  {!rows.length&&<p>Chưa có dữ liệu trong phạm vi này.</p>}
  {data.map(g=>{
   const percent=checks?(g.valid?100*g.pass/g.valid:null):100*g.count/max
   const caption=checks?(percent===null?'Chưa có lượt áp dụng':g.pass+'/'+g.valid+' đạt · '+percent.toLocaleString('vi-VN',{maximumFractionDigits:1})+'%'):g.count+(kpi?' điểm':' lỗi')
   return <button type="button" key={g.key} aria-pressed={selected===g.key} onClick={()=>select(selected===g.key?'':g.key)}>
    <span>{g.label}</span><span className="month-track"><i style={{width:Math.min(100,Math.max(0,percent??0))+'%',background:checks?'#16a34a':kpi?'#1769e0':'#dc2626'}}/></span><b>{caption}</b>
   </button>
  })}
  {detail&&<div className="month-detail"><strong>{detail.label}</strong>
   {detail.items.map((r,i)=><p key={i}>{(kpi?[r.staffId,r.department,r.ranking]:[String(r.date||'').slice(0,10).split('-').reverse().join('/'),r.person,r.department,checks?String(r.pass??0)+'/'+String(r.applied??0)+' đạt':r.status]).filter(Boolean).join(' · ')}</p>)}</div>}
 </section>
}
