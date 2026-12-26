import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {reportDocument} from '../lib/report-document.ts'
import {validReportDates} from '../lib/team-script.ts'

const packet={team:'cssd',from:'2026-12-01',to:'2026-12-26',blocks:[],data:{label:'</script><script>throw Error("unexpected")</script>'}}
const rendered=reportDocument('<h1>Preview</h1><div><?= json ?></div>',packet)
const bootstrap=rendered.match(/<script>([\s\S]*?)<\/script>/)[1]
const messages=[],window={}
vm.runInNewContext(bootstrap,{window,parent:{postMessage:(value,target)=>messages.push(JSON.parse(JSON.stringify({value,target})))}})
assert.deepEqual(JSON.parse(JSON.stringify(window.REPORT_DATA)),packet)
window.KSNK.load('2026-11-01','2026-11-30')
assert.deepEqual(messages,[{value:{type:'ksnk:report-period',from:'2026-11-01',to:'2026-11-30'},target:'*'}])
assert.match(rendered,/Content-Security-Policy/)
assert.doesNotMatch(rendered,/<\?=\s*json/)
const ui=fs.readFileSync(new URL('../app/TeamScripts.tsx',import.meta.url),'utf8')
assert.doesNotMatch(ui,/load:function\(\)\{\}/)
assert.match(ui,/reportDocument\(trial\.html,trial\.packet\)/)
assert.match(ui,/e\.source!==frame\.current\.contentWindow/)
assert.match(ui,/e\.origin!=='null'/)
assert.match(ui,/validReportDates\(from,to\).*runTrial\(\{from,to\}\)/)
assert.match(ui,/JSON\.stringify\(\{sheet,code,html,ppt,templateId,\.\.\.period\}\)/)
assert.match(ui,/if\(pending\.current\|\|busy\|\|remote\|\|!dept\)return/)
const route=fs.readFileSync(new URL('../app/api/report/dynamic/route.ts',import.meta.url),'utf8')
const start=route.indexOf("if (q.has('preview'))"),end=route.indexOf("if (q.has('program'))",start)
assert.ok(start!==-1&&end>start)
const branch=route.slice(start,end).replace("await import('../../../../lib/sheet-program')","await loadProgram()")
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor
const run=new AsyncFunction('q','u','editing','req','d','config','reply','deny','validReportDates','programSheet','loadProgram',branch)
const calls=[]
const base={sheet:'https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz/edit#gid=123',code:"const TEN_TAB='Tab A'; function phanTich(from,to){}",html:'<p>draft mới</p>',ppt:false,templateId:'initial'}
const request=body=>new Request('https://example.test/api/report/dynamic?dept=BP005&edit=1&preview=1',{method:'POST',headers:{origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify(body)})
async function invoke(body,admin=true){
 return run(new URLSearchParams({preview:'1'}),{admin},true,request(body),{id:'BP005'},{templates:[{id:'initial',legacy:'cssd'}]},(v,status=200)=>({status,...v}),()=>({status:403}),validReportDates,async(sheet,code,name)=>{calls.push({sheet,code,name});return {name,rows:[['Ngày']]};},async()=>({runSheetProgram:async(code,tab,team,from,to)=>{calls.push({code,team,from,to});return {team,from:from||'2026-12-01',to:to||'2026-12-26',blocks:[]}}}))
}
let result=await invoke(base)
assert.equal(result.status,200);assert.equal(result.packet.from,'2026-12-01');assert.equal(calls.at(-1).team,'cssd')
result=await invoke({...base,from:'2026-11-01',to:'2026-11-30'})
assert.equal(result.status,200);assert.equal(result.packet.from,'2026-11-01');assert.equal(result.packet.to,'2026-11-30')
assert.deepEqual([calls.at(-1).from,calls.at(-1).to],['2026-11-01','2026-11-30'])
assert.equal(result.html,base.html)
const count=calls.length
assert.equal((await invoke({...base,from:'2026-11-30',to:'2026-11-01'})).status,422)
assert.equal((await invoke({...base,from:'2026-11-01'})).status,422)
assert.equal((await invoke(base,false)).status,403)
assert.equal(calls.length,count)
console.log('PASS: preview message bridge, sandbox payload, draft script, default and custom periods, existing template identity, invalid date and permission rejection')
