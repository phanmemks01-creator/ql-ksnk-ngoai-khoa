import assert from 'node:assert/strict'
import fs from 'node:fs'
import {reportScopeKey, recordsForPeriod, assembleReportPacket, packetForPeriod, exportedBlockPeriod} from '../lib/report-period-isolation.ts'
const block={title:'Báo cáo',columns:['Ngày','Số lượng'],rows:[['2026-11-01',5]],analysis:'Kết quả',action:'Theo dõi'}
const independent={independent:true,period:['2026-11-01','2026-11-30'],signature:'script-a',selected:true,blocks:[block]}
const general={period:['2026-12-01','2026-12-26'],signature:'general-b',selected:true,blocks:[block]}
const ctx={team:'BP005',label:'Tổ',from:'2026-12-01',to:'2026-12-26'}
const records={private:independent,general}
assert.deepEqual(Object.keys(recordsForPeriod(records,ctx.from,ctx.to)),['private','general'])
const next={...ctx,from:'2026-10-01',to:'2026-10-31'}
assert.deepEqual(Object.keys(recordsForPeriod(records,next.from,next.to)),['private'])
const packet=assembleReportPacket(records,ctx)
assert.equal(packet.blocks.length,2)
assert.equal(packet.blocks[0].reportPeriod.independent,true)
assert.equal(exportedBlockPeriod(packet.blocks[0],'Không dùng'),'01/11/2026 – 30/11/2026')
const current=packetForPeriod(packet,next.from,next.to)
assert.equal(current.blocks.length,1)
assert.equal(current.blocks[0].reportPeriod.from,'2026-11-01')
assert.equal(assembleReportPacket(records,next).blocks.length,1)
assert.equal(packetForPeriod(assembleReportPacket({general},ctx),next.from,next.to),undefined)
assert.equal(reportScopeKey('Tổ A',''),reportScopeKey('Tổ A',undefined))
assert.notEqual(reportScopeKey('Tổ A',''),reportScopeKey('Tổ B',''))
assert.throws(()=>assembleReportPacket({private:independent,duplicate:independent},ctx),/cùng nguồn/)
const dashboard=fs.readFileSync(new URL('../app/LegacyDashboard.tsx',import.meta.url),'utf8')
const dynamic=fs.readFileSync(new URL('../app/DynamicReports.tsx',import.meta.url),'utf8')
const program=dynamic.slice(dynamic.indexOf('function ProgramView('),dynamic.indexOf('function ItemView('))
assert.match(dashboard,/showPrivate&&<DynamicPanel key=\{'dyn'\+scopeStamp\}/)
assert.doesNotMatch(dashboard,/ready&&!payload\.filters\.person&&<DynamicPanel/)
assert.doesNotMatch(program,/reportFrom|reportTo|generalReady/)
assert.match(program,/\.\.\.period/)
assert.match(program,/srcDoc=\{frameDocument\}/)
assert.match(dynamic,/key=\{JSON\.stringify\(\[id,from,to\]\)\}/)
console.log('PASS: independent report retained, stale general report excluded, actual export dates, scope isolation, duplicate check and lifecycle wiring')
