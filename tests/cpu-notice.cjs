const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs'),ts=require('typescript')
const code=ts.transpileModule(fs.readFileSync('app/api/cpu-notice/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
let user=null, calls=[]
const api={}
vm.runInNewContext(code,{exports:api,require:n=>({
 '../../../lib/auth':{actor:async()=>user},
 '../../../lib/cpu-sample':{sampleCpu:async(...args)=>{calls.push(args);return {rolling:true,manual:false,rollingMs:12960000}}}
})[n],Response,URL})
const post=(body,origin='https://local.test')=>api.POST(new Request('https://local.test/api/cpu-notice',{method:'POST',headers:{origin},body:JSON.stringify(body)}))
const get=()=>api.GET(new Request('https://local.test/api/cpu-notice'))
async function run(){
 assert.equal((await get()).status,401)
 user={admin:false}
 assert.equal((await post({manual:true})).status,403)
 assert.equal((await get()).status,200)
 const info=await (await get()).json()
 assert.equal(info.rolling,true);assert.equal(info.rollingMs,undefined)
 user.admin=true
 assert.equal((await post({seconds:-1})).status,400)
 assert.equal((await post({manual:true},'https://other.test')).status,403)
 assert.equal((await post({seconds:1013})).status,200)
 assert.deepEqual(calls.at(-1),[0,null,1013000])
 assert.equal((await post({manual:false})).status,200)
 assert.deepEqual(calls.at(-1),[0,false,null])
 console.log('PASS notice roles, origin, reference and manual signal')
}
run().catch(e=>{console.error(e);process.exitCode=1})
