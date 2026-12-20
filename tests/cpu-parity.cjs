const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
const current='app/api/modules/route.ts'
const fields= ['text','norm','same','num','numberOr','pick','fieldLabel','ymd','inRange','checklist','checklistConfig','checklistConfigFor','checklistRank','checklistKpi','checklistParityRow','formMaster','criterion','checklistDetail','formIndex','derived','collectDetails','buildChecklistParity','hasAssignee','computeKpi','taskScoreOf','rankFor','checklistPage','hospitalRow']
const read=f=>fs.readFileSync(f,'utf8')
const headers=Array.from({length:775},(_,i)=>({row_no:i+1,data:{'Mã phiếu':'GS-'+i,'Ngày giám sát':i%2?'2026-12-12':'2026-11-10','Bộ phận':i%3?'A':'B','Họ tên':'NV'+(i%35),'Mã mẫu phiếu':'P1','Điểm KPI':i%6-2}}))
const details=Array.from({length:5442},(_,i)=>({row_no:i+1,data:{'Mã phiếu':'GS-'+(i%775),'Kết quả':'Đạt','Nội dung tiêu chí':'Test','STT':1}}))
details[1].data={'Ma phieu':'GS-1','Kết quả':'Không đạt'}
const sheets={PHIEU_GIAMSAT:headers,CT_PHIEU_GIAMSAT:details}
function suite(path){
 const file=ts.createSourceFile('api.ts',read(path),ts.ScriptTarget.Latest,true)
 const source=file.statements.filter(n=>ts.isFunctionDeclaration(n)?fields.includes(n.name.text):ts.isVariableStatement(n)&&['normalizedLabels','S','PAGE','TASK_SCORE','DEFAULT_RULES'].includes(n.declarationList.declarations[0].name.text)).map(n=>n.getText(file)).join('\n')
 let requests=0
 const db=()=>({rpc:async(name,p)=>{
   if(p.p_details)requests++
   const rows=p.p_details?details.filter(r=>!r.data['Mã phiếu']||p.p_ids.includes(r.data['Mã phiếu'])):headers.filter(r=>!p.p_from||r.data['Ngày giám sát']>=p.p_from)
   return {data:rows.filter(r=>r.row_no>p.p_after).slice(0,1000)}
 }})
 const code=ts.transpile(source,{target:ts.ScriptTarget.ES2022})
 return new Function('readSheet','db','calls',code+';return {buildChecklistParity,computeKpi,calls}')(async key=>sheets[key]||[],db,()=>requests)
}
async function run(){
 const now=suite(current)
 const before=process.argv[2]?suite(process.argv[2]):null
 const measure=async(api,f)=>{
  const t=process.cpuUsage(),res=await api.buildChecklistParity(f,[],[])
  const used=process.cpuUsage(t)
  console.log('CPU ms',Math.round((used.user+used.system)/1000),res.rows.length,res.details.length)
  return res
 }
 const summary=await measure(now,{headersOnly:true})
 assert.equal(now.calls(),0)
 const single=await measure(now,{detailRow:'2'})
 assert.equal(single.details.length,8)
 assert.ok(single.details.every(r=>r.formId==='GS-1'))
 assert.equal((await measure(now,{department:'B',detailRow:'2'})).details.length,0)
 for(const f of [{},{from:'2026-12-01',department:'A'},{person:'NV1'},{formCode:'missing'}]){
  const result=await measure(now,f)
  if(before)assert.deepStrictEqual(result,await measure(before,f))
  if(!f.from&&!f.person&&!f.formCode){assert.deepEqual(result.rows,summary.rows);assert.equal(result.details.length,5442)}
 }
 const args=[[{name:'An'},{name:'Bình'}],[{assignee:'An; Bình|An',evalStatus:'TỐT'},{assignee:'An',evalStatus:'QUÁ HẠN'}],[{person:'Binh',percentKpi:3}],[{person:'An',points:2}],[]]
 const scores=now.computeKpi(...args)
 assert.deepEqual(scores.map(s=>s.total),[98,108])
 if(before)assert.deepStrictEqual(scores,before.computeKpi(...args))
 console.log('PASS checklist parity, page boundaries, role filters, detail selection, KPI')
}
run().catch(e=>{console.error(e.message.slice(0,360),e.stack.split('\n').slice(-4));process.exitCode=1})
