import {after} from 'next/server'
import {db} from './auth'

export function mailReady(){
 return process.env.VERCEL_ENV==='production'&&!!process.env.RESEND_API_KEY?.trim()&&!!process.env.KSNK_MAIL_FROM?.trim()
}

export function notifyNewWork(id:string){
 if(!mailReady()||!id)return
 try{
  after(async()=>{
   try{await deliver(id)}catch{console.warn('[work-mail] delivery failed')}
  })
 }catch{console.warn('[work-mail] scheduling failed')}
}

async function deliver(id:string){
 const client=db()
 const {data:t,error}=await client.from('cx_threads').select('kind,performers').eq('id',id).eq('units','{general}').maybeSingle()
 if(error)throw error
 if(!t||!['task','reminder'].includes(t.kind)||!Array.isArray(t.performers)||!t.performers.length)return
 const {data:people,error:pe}=await client.from('cx_people').select('id').in('id',t.performers).eq('active',true).eq('pending_login',false).eq('unit','general')
 if(pe)throw pe
 if(!people?.length)return
 const {data:links,error:le}=await client.from('nk_identity').select('uid,person').in('person',people.map(p=>p.id))
 if(le)throw le
 const title=t.kind==='task'?'Bạn có công việc mới':'Bạn có nhắc việc mới'
 for(const link of links||[]){
  try{
   const {data:{user}}=await client.auth.admin.getUserById(link.uid)
   if(!user?.email_confirmed_at||!user.email||user.app_metadata?.nk115_work_mail!==link.person)continue
   await sendMail(user.email,title,title+'. Đăng nhập để xem chi tiết tại https://ql-ksnk-ngoai-khoa-pied.vercel.app/ngoai-khoa?work='+t.kind+'\n\nBạn có thể tắt thư này trong Tài khoản → Liên kết email.','nk115-'+id+'-'+link.uid)
   await new Promise(resolve=>setTimeout(resolve,550))
  }catch{console.warn('[work-mail] recipient unavailable')}
 }
}

async function sendMail(email:string,title:string,text:string,key:string){
   if(!mailReady())return false
   const res=await fetch('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},
    body:JSON.stringify({from:process.env.KSNK_MAIL_FROM,to:[email],subject:'KSNK Ngoại khoa 115 | '+title,
     text})
   })
   if(!res.ok)console.warn('[work-mail] provider',res.status)
   return res.ok
}

export function testMail(email:string,uid:string,minute:number){
 return sendMail(email,'Kiểm tra nhận thông báo','Đây là thư thử do bạn yêu cầu từ phần mềm KSNK Ngoại khoa 115. Thao tác này không thay đổi tùy chọn nhận thông báo.','nk115-test-'+uid+'-'+minute)
}
