import {supabaseAdmin} from './supabase'

export async function sampleCpu(ms=0,manual:boolean|null=null,providerMs:number|null=null){
 const client=supabaseAdmin()
 if(!client)throw Error('No database')
 const {data,error}=await client.rpc('nk_cpu_sample',{p_ms:ms,p_manual:manual,p_provider_ms:providerMs}).abortSignal(AbortSignal.timeout(2400))
 if(error||!data)throw Error('CPU sample unavailable')
 return data
}
