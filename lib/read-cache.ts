// Per-worker, strictly bounded. A fresh input fingerprint and authorization precede
// every hit. Never reuse pending work across users or mutate a cached value.
const cache=new Map<string,{until:number;stamp:string;value:string}>()
let chars=0
function remove(key:string){
 const e=cache.get(key)
 if(e){chars-=e.value.length;cache.delete(key)}
}
export function validatedRead<T>(key:string,stamp:string|undefined,seconds:number,load:()=>T):T{
 if(!stamp||key.length>4096)return load()
 const now=Date.now()
 for(const [id,e] of cache)if(e.until<=now)remove(id)
 const hit=cache.get(key)
 if(hit&&hit.stamp===stamp)return JSON.parse(hit.value) as T
 const value=load()
 const encoded=JSON.stringify(value)
 if(encoded&&encoded.length<=2500000){
  remove(key)
  while(cache.size>=100||chars+encoded.length>8000000)remove(cache.keys().next().value!)
  cache.set(key,{until:now+seconds*1000,stamp,value:encoded})
  chars+=encoded.length
 }
 return value
}
