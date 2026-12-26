import type {Block,Packet} from './team-script'
export type LoadedReport={period?:[string,string];blocks:Block[];selected:boolean;signature:string;independent?:boolean}
export type ReportContext={team:string;label:string;from:string;to:string}
// Only a change of scope replaces the independent report container. Dates never do.
export function reportScopeKey(department:unknown,person:unknown):string{
 return JSON.stringify([String(department||''),String(person||'')])
}
export function recordForPeriod(record:LoadedReport,from:string,to:string){
 return record.independent===true||(record.period?.[0]===from&&record.period?.[1]===to)
}
export function recordsForPeriod(records:Record<string,LoadedReport>,from:string,to:string){
 return Object.fromEntries(Object.entries(records).filter(([,r])=>recordForPeriod(r,from,to)))
}
export function assembleReportPacket(records:Record<string,LoadedReport>,context:ReportContext):Packet|undefined{
 const used=new Set<string>(),blocks:Block[]=[]
 for(const r of Object.values(recordsForPeriod(records,context.from,context.to)))if(r.selected){
  if(used.has(r.signature))throw Error('Chỉ số này đã được chọn từ cùng nguồn. Bỏ chọn mẫu cũ trước.')
  used.add(r.signature)
  blocks.push(...r.blocks.map(b=>({...b,reportPeriod:r.period?{from:r.period[0],to:r.period[1],independent:r.independent===true}:b.reportPeriod})))
 }
 return blocks.length?{...context,blocks}:undefined
}
// A general-period refresh cannot temporarily expose stale calculated blocks in export.
export function packetForPeriod(packet:Packet|undefined,from:string,to:string):Packet|undefined{
 if(!packet)return undefined
 const blocks=packet.blocks.filter(b=>b.reportPeriod?b.reportPeriod.independent===true||(b.reportPeriod.from===from&&b.reportPeriod.to===to):packet.from===from&&packet.to===to)
 return blocks.length?{...packet,from,to,blocks}:undefined
}
export function exportedBlockPeriod(block:Block,fallback:string){
 const p=block.reportPeriod
 return p? [p.from,p.to].map(d=>d.split('-').reverse().join('/')).join(' – '):fallback
}
