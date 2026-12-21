const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,p)
const source=fs.readFileSync('app/LegacyDashboard.tsx','utf8')
const names=[...source.matchAll(/<h3 className="region-heading"><span>(\d+)\.<\/span> ([^<]*)<\/h3>/g)]
assert.equal(names.length,12)
for(const [,n,title] of names)assert.ok(source.includes("label:'"+n+". "+title+"'"))
assert.equal(source.match(/<AlertTable /g).length,1)
assert.ok(!source.includes('Trung tâm cảnh báo'))
const {meetingColumns}=require('../lib/meeting-columns.ts')
const {design,tablePages}=require('../lib/slide-design.ts')
const deck=new (require('pptxgenjs'))()
design(deck,'ocean')
const original=['STT','Phụ trách','Tiêu đề / nội dung công việc','Hạn','Trạng thái','Kết quả','Phê duyệt']
const record=['1','NV01','Kiểm tra trần nhà','21/12','Đang làm','Đã ghi nhận','Chưa yêu cầu']
const {columns,rows}=meetingColumns(original,[record])
assert.equal(columns[0],original[2])
assert.deepEqual(Object.fromEntries(columns.map((key,i)=>[key,rows[0][i]])),Object.fromEntries(original.map((key,i)=>[key,record[i]])))
let page=0
tablePages(deck,'Kế hoạch tuần','KSNK','Tháng 12',columns,rows,()=>++page)
;(async()=>{
 const z=await require('jszip').loadAsync(await deck.write({outputType:'nodebuffer'}))
 assert.equal(page,2)
 for(let i=1;i<=page;i++)assert.ok((await z.file('ppt/slides/slide'+i+'.xml').async('string')).includes(record[2]))
 console.log('PASS 12 regions, one alerts list, editable PowerPoint with persistent task titles')
})().catch(e=>{console.error(e);process.exitCode=1})
