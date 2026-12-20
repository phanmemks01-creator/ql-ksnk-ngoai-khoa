const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const {renderToStaticMarkup} = require('react-dom/server')
const source = fs.readFileSync('app/LegacyDashboard.tsx','utf8')
const ast = ts.createSourceFile('dashboard.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
const names = new Set(['text','normalize','enabledFlag','isWaitingManager','SummaryStrip','summaryDone','summaryMatches','TaskSummaryCards','reminderStatusGroup','reminderMatches','ReminderSummaryCards','ViolationSummary','violationState'])
const parts = ast.statements.filter(n=>names.has(n.name?.text)||/^(const (summaryLabels|reminderCardLabels|violationStates))\b/.test(n.getText(ast))).map(n=>n.getText(ast))
const code=ts.transpileModule(parts.join('\n'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText
const today='2026-12-21'
const ended=ts.transpileModule(fs.readFileSync('lib/work-warning-policy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText
const isEnded=Function('exports',ended+';return exports.isWorkEnded')({})
const {tasks,reminders,match,rematch}=Function('exports','require','dayVN','isWorkEnded',code+';return {tasks:TaskSummaryCards,reminders:ReminderSummaryCards,match:summaryMatches,rematch:reminderMatches}')({},require,()=>today,isEnded)
const rows=Array.from({length:12},(_,i)=>({status:i<8?'ĐANG LÀM':i===8?'CHƯA BẮT ĐẦU':'QUÁ HẠN',endDate:i===0?today:i>8?'2026-12-20':'2026-12-25',approvalStatus:i<5?'CHỜ PHÊ DUYỆT':''}))
for(const [key,n] of Object.entries({total:12,inProgress:8,overdue:3,notStarted:1,pendingApproval:5,today:1,completed:0})){
 assert.equal(rows.filter(r=>match(r,key,today)).length,n,key)
}
const html=renderToStaticMarkup(tasks({rows,value:'total'}))
assert.match(html,/Đang làm<\/span><b>8</)
assert.match(html,/Đến hạn hôm nay<\/span><b>1</)
assert.equal(match({status:'CHƯA HOÀN THÀNH'},'completed'),false)
assert.equal(match({status:'ĐÃ HOÀN THÀNH',endDate:'2026-12-19'},'overdue'),false)
const notes=[{status:'ĐÃ XONG',daily:true},{status:'ĐANG THỰC HIỆN',daily:true},{status:'CHƯA THỰC HIỆN',deadline:'2026-12-20'}]
for(const key of ['late','daily','progress','done','start'])assert.equal(notes.filter(r=>rematch(r,key,today)).length,1)
assert.match(renderToStaticMarkup(reminders({rows:notes,selected:'daily',today})),/Tổng nhắc việc<\/span><b>3</)
assert.doesNotMatch(source,/<ModuleSummary\b/)
console.log('PASS single summary: tasks, overlapping dates, approvals and daily reminders')
