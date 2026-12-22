const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,p)
const {runSheetProgram}=require('../lib/sheet-program.ts')
const {template,source,validate,directScript}=require('../lib/dynamic.ts')
const tab={id:'abcdefghijklmnopqrstuvw',gid:'1',name:'TEST',rows:[['Ngày','Tên'],['2026-12-01','A'],['2026-12-02','B']]}
const run=code=>runSheetProgram(code,tab,'BP1','2026-12-01','2026-12-01')
const code=`function phanTich(from,to){
 const rows=SpreadsheetApp.openById('abcdefghijklmnopqrstuvw').getSheetByName('TEST').getRange(2,1,2,2).getValues()
 return [{title:'Test',columns:['Ngày','Lượt'],rows:rows.filter(r=>r[0]>=from&&r[0]<=to).map(r=>[r[0],1]),analysis:'OK',action:'OK'}]
}`
async function check(){
 const s={...source,id:'s',kind:'web',name:'Source'}
 const t={...template,id:'t',source:'s',name:'Script',script:true,enabled:true,code,scriptSheet:'https://docs.google.com/spreadsheets/d/'+tab.id+'/edit#gid=1'}
 const test=x=>validate({sources:[s],templates:[x]})
 test(t)
 const automatic=code=>runSheetProgram(code,tab,'BP1')
 const customPeriod=await automatic(code+"\nfunction kyBaoCao(){return {from:'2026-12-02',to:'2026-12-02'}}")
 assert.deepEqual(customPeriod.blocks[0].rows,[['2026-12-02',1]])
 const deployed=code+`
function doGet(e){
   const {format,from='2026-12-01',to='2026-12-02'}=e.parameter
   if(format!=='json')throw Error('format')
   return ContentService.createTextOutput(JSON.stringify({team:'BP1',from,to,blocks:phanTich(from,to)})).setMimeType(ContentService.MimeType.JSON)
 }`
 assert.equal((await automatic(deployed)).blocks[0].rows.length,2)
 assert.equal((await run(deployed)).blocks[0].rows.length,1)
 await assert.rejects(automatic(deployed.replace("team:'BP1'","team:'BP2'")))
 await assert.rejects(automatic(deployed.replace('2026-12-02','2026-02-30')))
 test({...t,includePpt:true})
 assert.throws(()=>test({...t,includePpt:'yes'}))
 const both=await run(code.replace('return [','return {data:{total:1},blocks:[').replace("action:'OK'}]","action:'OK'}]}"))
 assert.equal(both.data.total,1)
 assert.equal(both.blocks.length,1)
 assert(directScript(t,s))
 assert.throws(()=>test({...t,code:''}))
 test({...t,code:'',scriptSheet:'',url:'https://script.google.com/macros/s/1234567890123456/exec'})
 assert.deepEqual((await run(code)).blocks[0].rows,[['2026-12-01',1]])
 assert.equal((await run('function phanTich(){return {data:typeof process+typeof fetch+typeof require}}')).data,'undefinedundefinedundefined')
 await assert.rejects(run(code.replace(tab.id,'other')))
 await assert.rejects(run('function phanTich(){while(true){}}'),/Quá thời gian/)
 assert.equal((await run(code)).blocks.length,1)
 console.log('PASS sheet program, URL only, dates, custom data, isolation, timeout and recovery')
}
check().catch(e=>{console.error(e);process.exitCode=1})
