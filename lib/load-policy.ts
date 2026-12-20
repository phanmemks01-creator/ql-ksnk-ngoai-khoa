// Soft controls only. No limit on submissions, logins or manual refresh.
export function pressure(percent:number){
 return percent>=95?4:percent>=85?3:percent>=70?2:percent>=50?1:0
}
let mode=0
export function readPressure(response:Response){
 const header=response.headers.get('X-KSNK-Load')
 if(header!==null&&/^[0-4]$/.test(header))mode=Number(header)
}
export function backgroundDelay(base:number){
 return [base,Math.max(base,350),800,1800,3500][mode]
}
export function highPressure(){return mode>=3}

// At high pressure serialize heavy exports across tabs on this origin.
// The server still performs all access checks at dispatch time.
export async function exportRequest(url:string,init:RequestInit){
 if(!highPressure()||typeof navigator==='undefined'||!navigator.locks)return fetch(url,init)
 return navigator.locks.request('ksnk-report-export',async()=>fetch(url,init))
}
