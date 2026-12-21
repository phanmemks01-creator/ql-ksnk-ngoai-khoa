// Share only the current UI render's pending reads. No stored files across sessions.
type Attachment={id:string;file_name:string;mime_type:string;created_at:string;url:string}
type Listing={files:Attachment[]}
type Pending={resolve:(value:Listing)=>void;reject:(error:unknown)=>void;promise:Promise<Listing>}
const groups=new Map<string,Map<string,Pending>>()
async function single(module:string,id:string):Promise<Listing>{
 const r=await fetch('/api/evidence?module='+encodeURIComponent(module)+'&legacy_id='+encodeURIComponent(id),{cache:'no-store'})
 const data=await r.json()
 if(!r.ok||!data.ok)throw Error(data.error||'Không tải được minh chứng')
 return data
}
async function flush(module:string,group:Map<string,Pending>){
 groups.delete(module)
 const ids=[...group.keys()]
 for(let start=0;start<ids.length;start+=20){
  const refs=ids.slice(start,start+20)
  try{
   const r=await fetch('/api/evidence',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'listBatch',module,refs})})
   const data=await r.json()
   if(!r.ok||!data.ok||data.items?.length!==refs.length)throw Error(data.error||'Không tải được minh chứng')
   refs.forEach((id,i)=>{
    const item=data.items[i],entry=group.get(id)!
    if(!Array.isArray(item?.files))entry.reject(Error('Minh chứng ngoài phạm vi bộ phận'))
    else entry.resolve(item)
   })
  }catch(error){refs.forEach(id=>group.get(id)!.reject(error))}
 }
}
export function listEvidence(module:string,id:string){
 if(!/^[a-zA-Z0-9_:.\-]{1,120}$/.test(id))return single(module,id)
 let group=groups.get(module)
 if(!group){
  group=new Map()
  groups.set(module,group)
  const queue=group
  queueMicrotask(()=>void flush(module,queue))
 }
 const pending=group.get(id)
 if(pending)return pending.promise
 let resolve!:Pending['resolve'],reject!:Pending['reject']
 const promise=new Promise<Listing>((ok,no)=>{resolve=ok;reject=no})
 group.set(id,{resolve,reject,promise})
 return promise
}
