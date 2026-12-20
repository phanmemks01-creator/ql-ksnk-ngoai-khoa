const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const Pptx=require('pptxgenjs')
const JSZip=require('jszip')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,p)
const {preset,teams,script,assess,previousPeriod}=require('../lib/team-performance.ts')
const {validSource,sourceMetrics}=require('../lib/source-metrics.ts')
const {loadCssdReport}=require('../lib/cssd-report.ts')
const {design}=require('../lib/slide-design.ts')
const {chartSlides}=require('../lib/studio-slides.ts')
async function test(){
 for(const key of Object.keys(teams)){
  const cfg=preset(key)
  cfg.spreadsheet='a'.repeat(30)
  assert(validSource(cfg))
  const headers=['Ngày',...cfg.metrics.flatMap(m=>[m.column,m.denominator].filter(Boolean))]
  const ms=sourceMetrics(cfg,[headers,['2/12/2026','15','2','2','1','1'],['3/12/2026','10','2','8','2','9']], '2026-12-01','2026-12-31')
  assert.deepEqual(ms.map(m=>m.value),[25,40,30])
  assert.equal(sourceMetrics(cfg,[headers,['2/12/2026','0','0','0','0','0']],'','')[1].value,null)
  assert(assess({...ms[1],target:70}).miss)
  assert(!assess({...ms[1],target:70,direction:'max'}).miss)
  new (require('vm').Script)(script(key))
 }
 assert.deepEqual(previousPeriod('2026-12-01','2026-12-31'),{from:'2026-11-01',to:'2026-11-30'})
 assert.equal(previousPeriod('2024-03-01','2024-03-31').to,'2024-02-29')
 delete process.env.GOOGLE_SHEETS_CLIENT_EMAIL
 delete process.env.GOOGLE_SHEETS_PRIVATE_KEY
 global.fetch=async()=>new Response('id,ngày,,tên bộ pt,,,,TÌNH TRẠNG,,trạng thái\n'+Array(10500).fill('1,15/12/2026,,A,,,,Đủ,,Đang xử lý').join('\n')+'\n2,12/11/2026,,B,,,,Thiếu,,')
 const r=await loadCssdReport({cssdReportUrl:'a'.repeat(30)},'2026-12-01','2026-12-31')
 assert.equal(r.total,10500);assert.equal(r.statusSummary.DU,10500);assert.equal(r.priorTotal,1)
 const p=new Pptx();design(p,'ocean')
 let n=0
 chartSlides(p,{board:{team:'CSSD',metrics:[{label:'Số lượt',unit:'lượt',value:3}]},entries:[{title:'CSSD',c:{kind:'Kết hợp',source:'tasks',color:'#112244'},keys:['A','B'],now:new Map([['A',1],['B',2]]),past:new Map()}]},'CSSD','12/2026',()=>++n)
 const z=await JSZip.loadAsync(await p.write({outputType:'nodebuffer'}))
 const xml=await z.file('ppt/charts/chart1.xml').async('string')
 assert(xml.includes('c:barChart')&&xml.includes('c:lineChart'));assert.equal(n,2)
 console.log('PASS 4 teams, weighted monitoring, periods, 10500 CSSD rows, combo chart and team slide')
}
test().catch(e=>{console.error(e);process.exitCode=1})
