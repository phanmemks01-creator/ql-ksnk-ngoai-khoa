'use client'
import {createContext,useState} from 'react'
import {metrics,types,groups,axes,initial,summarize,value,type Choice,type Point} from '../lib/monitor115'
export const FormSettings=createContext<(id:string)=>React.ReactNode>(()=>null)
export function Controls({c,set,matrix=false,chartOnly=false}:{chartOnly?:boolean;c:Choice;set:(v:Choice)=>void;matrix?:boolean}){
 return <div style={{display:'flex',gap:8,flexWrap:'wrap',margin:'10px 0'}}>
 {([['metric','Chỉ số',metrics],['axis','Phân tích theo',matrix?axes:groups],['type','Dạng biểu đồ',types]] as const).map(([k,label,list])=><label key={k} style={{minWidth:0,flex:'1 1 130px',fontSize:13,color:'#234262'}}>{label}
 <select style={{display:'block',width:'100%',height:39,padding:'5px 7px',background:'#f5f9ff',border:'1px solid #ccdced',borderRadius:8,color:'#123254'}} value={c[k]} onChange={e=>set({...c,[k]:e.target.value})}>
 {Object.entries(list).filter(([id])=>!chartOnly||id!=="table").map(([id,s])=><option key={id} value={id}>{s}</option>)}</select></label>)}
 </div>
}
export function Graph({rows,c}:{rows:Point[];c:Choice}){
 const data=rows.filter(r=>value(r,c)!==null),pct=metrics[c.metric].includes('%')
 const max=pct?100:Math.max(1,...data.map(r=>value(r,c)!))
 const color=['errors','errorRate'].includes(c.metric)?'#c54730':'#0869cf'
 const fmt=(v:number|null)=>v==null?'—':v.toLocaleString('vi-VN')+(pct?'%':'')
 const y=(r:Point)=>170-138*value(r,c)!/max
 return <div style={{minWidth:0,overflowX:'auto',marginBottom:10}}>
 <strong>{metrics[c.metric]} · {rows.length} nhóm</strong>
 {!rows.length?<p>Chưa có dữ liệu trong phạm vi đã chọn.</p>:c.type==='horizontal'?rows.map((r,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'minmax(85px,36%) 1fr auto',alignItems:'center',gap:9,padding:'6px 0',overflowWrap:'anywhere'}}>
 <span>{r.label}</span><div style={{background:'#e7effa',borderRadius:5}}><div style={{height:12,width:100*(value(r,c)??0)/max+'%',background:color,borderRadius:5}}/></div><b>{fmt(value(r,c))}</b></div>):c.type!=='table'&&data.length>0?<div style={{minWidth:data.length*94,display:'grid',gridTemplateColumns:'repeat('+data.length+',1fr)',position:'relative'}}>
 {c.type==='line'&&<svg aria-hidden width="100%" height="180" viewBox={'0 0 '+data.length*100+' 180'} preserveAspectRatio="none" style={{position:'absolute',top:0,left:0}}><polyline points={data.map((r,i)=>(i*100+50)+','+y(r)).join(' ')} stroke={color} strokeWidth={3} vectorEffect="non-scaling-stroke" fill="none"/></svg>}
 {data.map((r,i)=><div key={i} style={{textAlign:'center',position:'relative',padding:'180px 4px 5px',overflowWrap:'anywhere',fontSize:13}}><b style={{position:'absolute',top:y(r)-24,left:0,right:0}}>{fmt(value(r,c))}</b><div style={{position:'absolute',top:y(r),left:c.type==='line'?'calc(50% - 4px)':'28%',width:c.type==='line'?8:'44%',height:c.type==='line'?8:170-y(r),borderRadius:4,background:color,transform:c.type==='line'?'translateY(-4px)':''}}/>{r.label}</div>)}</div>:null}
 {data.length<rows.length&&<p>Chưa có lượt áp dụng nên chưa tính tỷ lệ cho {rows.length-data.length} nhóm.</p>}
 </div>
}
export function Monitor({rows,start=initial,onChange,current,title}:{rows:Record<string,any>[];start?:Choice;onChange?:(v:Choice)=>void;current?:Choice;title?:string}){
 const [local,set]=useState(start),c=current||local
 const list=summarize(rows,c)
 return <section style={{minWidth:0,padding:12,background:'white',color:'#123358',border:'1px solid #dae6f4',borderRadius:12,margin:'10px 0'}}>
 {title&&<h3 style={{background:'#102f54',padding:14,color:'white',borderRadius:9,margin:0}}>{title}</h3>}
 <div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:10}}>{[['Số phiếu',rows.length],['Lượt đạt',list.reduce((n,r)=>n+r.pass,0)],['Chưa đạt',list.reduce((n,r)=>n+r.errors,0)],['Tỷ lệ đạt',value({label:'',forms:0,errors:0,pass:list.reduce((n,r)=>n+r.pass,0),total:list.reduce((n,r)=>n+r.total,0)},{...c,metric:'rate'})?.toLocaleString('vi-VN')+'%']].map(([label,n],j)=><div key={j} style={{flex:'1 1 100px',padding:12,background:j?'#eff6ff':'#0869cf',color:j?'#12335a':'white',borderRadius:10}}>{label}<strong style={{display:'block',fontSize:21}}>{n==='undefined%'?'—':n}</strong></div>)}</div>
 <Controls c={c} set={onChange||set}/><Graph rows={list} c={c}/>
 {!!list.length&&<div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'left',fontSize:14}}><thead><tr>{[groups[c.axis as keyof typeof groups],'Phiếu','Áp dụng','Đạt','Chưa đạt','% đạt','% chưa đạt'].map(x=><th key={x} style={{padding:7,whiteSpace:'nowrap',background:'#edf5ff'}}>{x}</th>)}</tr></thead>
 <tbody>{list.map((r,i)=><tr key={i}><td style={{padding:8,minWidth:165}}><details><summary style={{cursor:'pointer'}}>{r.label}</summary>{r.items?.map((a,j)=><p key={j}>{[a.date,a.formName||a.formCode,a.person||a.staffName,a.department,a.supervisor].filter(Boolean).join(' · ')}</p>)}</details></td>
 {[r.forms,r.total,r.pass,r.errors,value(r,{...c,metric:'rate'}),value(r,{...c,metric:'errorRate'})].map((v,j)=><td key={j} style={{padding:7}}>{v?.toLocaleString('vi-VN')??'—'}</td>)}</tr>)}</tbody></table></div>}
 </section>
}
