import type {Block} from './team-script'
import type {Card} from './meeting-cards'
export function performanceCards(blocks:Block[]):Card[]{
 return blocks.map((b,index)=>{
  const value=b.columns[0]==='Từ ngày'&&b.columns[1]==='Đến ngày'&&b.columns[2]==='Kỳ'?3:1
  const date=(d:string)=>d.split('-').reverse().join('/')
  const period=b.reportPeriod?date(b.reportPeriod.from)+' – '+date(b.reportPeriod.to):''
  const values=b.rows.map(row=>Number(row[value]))
  const limit=b.columns.findIndex(c=>/định mức|ngưỡng/i.test(c))
  const threshold=limit>=0&&b.rows.length&&b.rows.every(r=>String(r[limit]).trim()!==''&&Number.isFinite(Number(r[limit]))&&Number(r[limit])===Number(b.rows[0][limit]))?Number(b.rows[0][limit]):undefined
  const plot=b.chart&&values.length&&values.every(Number.isFinite)&&b.rows.every(r=>String(r[value]).trim()!=='')?{
   type:b.chart,labels:b.rows.map(r=>String(r[value-1])),values,name:b.columns[value],threshold
  }:undefined
  return {id:'perf-'+index,code:'perf-'+index,region:'performance',title:b.title,period,plot,
   badge:b.rows.length+' dòng',summary:b.columns.join('  ·  '),original:b.analysis,note:[b.analysis,b.action].filter(Boolean).join('\n'),
   items:b.rows.map(r=>({label:String(r[0]),detail:r.slice(1).join(' · ')}))}
 })
}
