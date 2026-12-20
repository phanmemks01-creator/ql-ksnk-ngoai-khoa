const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p)
const {validatedRead}=require('../lib/read-cache.ts')
const {pressure,backgroundDelay,readPressure}=require('../lib/load-policy.ts')
const {measured,budgetLevel}=require('../lib/cpu-budget.ts')
async function test(){
 let count=0
 const load=()=>({records:[++count]})
 const fetchRows=(id,stamp)=>validatedRead(id,stamp,60,load)
 fetchRows('viewerA','v1').records.pop()
 assert.deepEqual(fetchRows('viewerA','v1').records,[1])
 assert.deepEqual(fetchRows('viewerB','v1').records,[2])
 assert.deepEqual(fetchRows('viewerA','v2').records,[3])
 assert.deepEqual(fetchRows('viewerA',undefined).records,[4])
 assert.deepEqual([0,49,50,69,70,84,85,94,95,100].map(pressure),[0,0,1,1,2,2,3,3,4,4])
 process.env.VERCEL_ENV='production'
 process.env.KSNK_CPU_PERCENT_FLOOR='95'
 assert.equal(budgetLevel(),4)
 const res=await measured(async()=>measured(async()=>Response.json({saved:true})))
 readPressure(res)
 assert.deepEqual(await res.json(),{saved:true})
 assert.equal(backgroundDelay(200),3500)
 delete process.env.KSNK_CPU_PERCENT_FLOOR
 await assert.rejects(measured(async()=>{throw Error('test')}),/test/)
 assert.equal(globalThis.ksnkCpu.active,0)
 assert.equal(globalThis.ksnkCpu.minutes.size,1)
 console.log('PASS cache isolation, invalidation, soft budget, nested calls, errors')
}
test().catch(e=>{console.error(e);process.exitCode=1})
