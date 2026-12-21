const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,p)
const {briefForm}=require('../lib/checklist-brief.ts')
const {powerpoint}=require('../lib/export-matrix.ts')
const {ranked}=require('../lib/matrix.ts')
const zip=require('jszip')
async function run(){
 const marks=Array.from({length:347},(_,i)=>({formId:'f'+(i%71),criterionId:'c'+(i%5),content:'Tiêu chí '+(i%5),result:'Đạt'}))
 const brief=briefForm({formCode:'VSMT-P02',marks})
 assert.deepEqual([brief.forms,brief.total,brief.pass,brief.errors,brief.rate],[71,347,347,0,'100%'])
 const rows=ranked(marks,'criterion','stack',10)
 assert.equal(rows.length,5)
 const chart={labels:rows.map(r=>r.label),pass:rows.map(r=>r.passRate),fail:rows.map(r=>r.errorRate),errors:rows.map(r=>r.errors),passed:rows.map(r=>r.pass)}
 const data={title:'VSMT-P02',department:'KSNK',period:'Tháng 12',columns:['Tiêu chí','Đạt (%)'],rows:rows.map(r=>[r.label,r.passRate]),chart,brief}
 for(const kind of ['stack','bar','horizontal','line','area','pareto','donut','table','heat']){
  const deck=await zip.loadAsync(await powerpoint({...data,kind}))
  const count=['table','heat'].includes(kind)?0:1
  assert.equal(deck.file(/^ppt\/charts\/chart\d+\.xml$/).length,count,kind)
  assert.equal(deck.file(/^ppt\/embeddings\/.*\.xlsx$/).length,count,kind)
  const text=(await Promise.all(deck.file(/^ppt\/slides\/slide\d+\.xml$/).map(f=>f.async('string')))).join('')
  for(const label of ['Lượt tiêu chí hợp lệ','71','347','100%','Kết luận','Kiến nghị và hướng khắc phục'])assert.ok(text.includes(label),kind+' '+label)
 }
 const long=Object.fromEntries(Object.entries(chart).map(([k,v])=>[k,Array.from({length:13},(_,i)=>k==='labels'?'Tiêu chí có nội dung chi tiết cần phân trang '+i:v[i%5])]))
 const deck=await zip.loadAsync(await powerpoint({...data,kind:'stack',chart:long}))
 assert.equal(deck.file(/^ppt\/charts\/chart\d+\.xml$/).length,2)
 console.log('PASS VSMT-P02, 7 native charts, table and heat exports, pagination')
}
run().catch(e=>{console.error(e);process.exitCode=1})
