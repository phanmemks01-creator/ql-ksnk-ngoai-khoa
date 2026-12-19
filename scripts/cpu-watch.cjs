// Optional self-hosted runtime only. Measures process CPU relative to allocated cores.
const cores=Number(process.env.KSNK_CPU_CORES||1)
if(!Number.isFinite(cores)||cores<=0)throw Error('KSNK_CPU_CORES must be positive')
let previous=process.cpuUsage(),last=performance.now(),level=0
setInterval(()=>{
 const tick=performance.now(),next=process.cpuUsage()
 const percent=100*(next.system+next.user-previous.system-previous.user)/((tick-last)*1000*cores)
 const current=[90,75,50].find(n=>percent>=n)||0
 if(current!==level)console.warn(JSON.stringify({event:'ksnk.cpu',at:new Date().toISOString(),cores,percent:Math.round(percent*10)/10,threshold:current,previous:level}))
 previous=next;last=tick;level=current
},60000).unref()
