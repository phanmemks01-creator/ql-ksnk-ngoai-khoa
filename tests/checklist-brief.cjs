const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const Pptx=require('pptxgenjs')
const JSZip=require('jszip')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,p)
const {briefForm,checklistBriefs,briefSlides}=require('../lib/checklist-brief.ts')
const {design}=require('../lib/slide-design.ts')
const {powerpoint,excel}=require('../lib/export-matrix.ts')
const marks=['Đạt','Đạt','Không đạt','Kém','Không áp dụng',''].map((result,i)=>({formId:'f'+i,criterionId:'01',content:'Tiêu chí thử',result}))
const a={marks,formCode:'GS-01',formName:'Vệ sinh tay'},b={formCode:'GS-02',formName:'Dụng cụ',marks:[marks[4]]}
const filters={from:'2026-12-01',to:'2026-12-31',department:'CSSD'}
const opinions=['Đồ vải','CSSD'].map(department=>({department,fromDate:filters.from,toDate:filters.to,formCode:a.formCode,opinion:'Ý kiến '+department}))
const items=checklistBriefs({filters,formMatrices:[a,b],opinions})
assert.deepEqual(items.map(x=>[x.rate,x.opinion]),[['50%','Ý kiến CSSD'],['—','']])
assert.equal(items[0].errors,2);assert.equal(items[0].missing,1);assert.equal(items[0].na,1)
assert.equal(briefForm({marks:[marks[0]]}).rate,'100%')
assert.equal(briefForm({marks:[marks[2]]}).rate,'0%')
assert.match(items[1].conclusion,/Chưa đủ/)
async function run(){
 const p=new Pptx();design(p,'lagoon')
 let pages=0
 briefSlides(p,items,'CSSD','T12',()=>++pages)
 assert.equal(pages,3)
 const data={title:'Bảng kiểm',department:'CSSD',period:'T12',brief:items[0],columns:['Tên','Số lượng'],rows:[['Đạt',2]]}
 for(const buf of [await p.write({outputType:'nodebuffer'}),await powerpoint(data),await excel(data)]){
  const z=await JSZip.loadAsync(buf)
  const xml=(await Promise.all(Object.keys(z.files).filter(n=>n.endsWith('.xml')).map(n=>z.file(n).async('string')))).join('')
  for(const text of ['Kết luận','Kiến nghị','Ý kiến CSSD','Tiêu chí thử'])assert(xml.includes(text),text)
  assert(!xml.includes('Ý kiến Đồ vải'))
 }
 console.log('PASS scope, per-form conclusions, zero denominator, N/A, poor, unresolved, PPTX and XLSX')
}
run().catch(e=>{console.error(e);process.exitCode=1})
