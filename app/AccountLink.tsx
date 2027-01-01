'use client'
import {useState,useEffect} from 'react'
export default function AccountLink(){
 const [busy,lock]=useState(false),[note,set]=useState('')

 useEffect(()=>{const msg=sessionStorage.getItem('nk-link-status');if(msg){set(msg);sessionStorage.removeItem('nk-link-status')}},[])
 return <details open={!!note||undefined} className="scope-board" style={{padding:16,marginBottom:14,background:"white",borderRadius:12,color:"#183859"}}><summary style={{cursor:"pointer",fontWeight:700}}>Liên kết email để nhận thông báo trực tiếp</summary>
 <p>Bạn vẫn dùng được tài khoản nội bộ. Để nhận tin trực tiếp, hãy đăng ký email, mở thư xác nhận rồi quay lại bấm <strong>Liên kết</strong>. Nếu email đã xác minh, bạn có thể liên kết ngay.</p>
 <p>Khi hết phiên, đăng nhập lại bằng email và mật khẩu Supabase. Khi nút đồng bộ hiện <strong>● Trực tuyến</strong>, bạn có thể nhận thông báo ngay trong phần mềm.</p>
 <MailPreference/>
 <form style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'end'}} onSubmit={async e=>{
 e.preventDefault()
 const form=e.currentTarget,mode=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value
 if(mode!=='unlink'&&(!form.email.value.trim()||!form.secret.value)){set('Nhập email và mật khẩu Supabase.');return}
 if(!mode||mode==='unlink'&&!confirm('Dừng đăng nhập bằng email đã liên kết?'))return
 lock(true)
 try{
 const res=await fetch('/api/live',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...Object.fromEntries(new FormData(form)),mode})})
 const v=await res.json()
 if(!res.ok)set(v.error)
 else if(v.registered){form.reset();set(v.confirmed?'Đã đăng ký. Nhập lại thông tin và bấm Liên kết.':'Kiểm tra email xác nhận, sau đó quay lại và bấm Liên kết.')}
 else {sessionStorage.setItem('nk-link-status',mode==='unlink'?'Đã hủy liên kết.':'Đã liên kết email.');location.reload()}
 }catch{set('Kiểm tra kết nối.')}finally{lock(false)}
 }}>
 <label style={{display:'grid',gap:5,flex:'1 1 180px'}}>Mật khẩu nội bộ<input style={{width:'100%',padding:10,border:'1px solid #b8cada',borderRadius:8}} required type="password" autoComplete="current-password" name="password" placeholder="Mật khẩu nội bộ"/></label>
 <label style={{display:'grid',gap:5,flex:'1 1 180px'}}>Email cá nhân<input style={{width:'100%',padding:10,border:'1px solid #b8cada',borderRadius:8}} type="email" name="email" autoComplete="email" placeholder="Email cá nhân"/></label>
 <label style={{display:'grid',gap:5,flex:'1 1 180px'}}>Mật khẩu Supabase<input style={{width:'100%',padding:10,border:'1px solid #b8cada',borderRadius:8}} name="secret" type="password" autoComplete="new-password" placeholder="Mật khẩu Supabase"/></label>
 <button style={{borderRadius:8,padding:10,background:"#15559b",color:"white"}} disabled={busy} value="link">Liên kết</button><button style={{borderRadius:8,padding:10,background:"#15559b",color:"white"}} disabled={busy} value="register">Đăng ký và gửi xác nhận</button><button style={{borderRadius:8,padding:10,background:"#15559b",color:"white"}} disabled={busy} value="unlink">Hủy liên kết</button>
 </form><small>Khi đăng ký, đặt mật khẩu Supabase riêng từ 12 ký tự. Không nhập mật khẩu hộp thư.</small><p role="status">{note}</p></details>
}

function MailPreference(){
 const [prefs,setPrefs]=useState<{ready:boolean;linked:boolean;enabled:boolean;address?:string}|null>(null)
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function update(enabled?:boolean|'test'){
  setBusy(true)
  try{
   const r=await fetch('/api/live/mail',enabled===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(enabled==='test'?{test:true}:{enabled})})
   const data=await r.json()
   if(!r.ok)throw Error(data.error||'Không tải được tùy chọn email.')
   setPrefs(data);setMessage(enabled==='test'?'Dịch vụ đã tiếp nhận thư thử. Hãy kiểm tra hộp thư và thư rác.':'')
  }catch(e){setMessage(e instanceof Error?e.message:'Kiểm tra kết nối mạng.')}finally{setBusy(false)}
 }
 useEffect(()=>{void update()},[])
 return <section style={{background:'#eef6ff',padding:12,borderRadius:8,marginBottom:14}}>
 <strong style={{display:'block',marginBottom:8}}>{prefs?.linked?'Đã liên kết '+prefs.address:prefs?'Chưa liên kết email':'Trạng thái liên kết'}</strong>
 <label style={{display:'flex',gap:8,alignItems:'center'}}><input type="checkbox" style={{width:18,height:18}} checked={!!prefs?.enabled} disabled={busy||!prefs?.linked||(!prefs.ready&&!prefs.enabled)} onChange={e=>void update(e.target.checked)}/>Nhận email khi được giao việc hoặc nhận nhắc việc mới</label>
 <small style={{display:"block",margin:"8px 0"}} role="status">{message||(prefs?(!prefs.ready?'Chưa cấu hình gửi thư công việc. Bạn vẫn có thể liên kết email để nhận tin trong phần mềm.':!prefs.linked?'Liên kết email đã xác minh trước khi bật.':prefs.enabled?'Đã bật. Thư chỉ chứa thông báo và đường dẫn đăng nhập.':'Đã tắt gửi thư. Thông báo trong phần mềm vẫn hoạt động.'):'Đang kiểm tra…')}</small>
 <button type="button" disabled={busy||!prefs?.linked||!prefs.ready} onClick={()=>void update('test')}>Gửi thư thử cho tôi</button>{' '}
 <button type="button" disabled={busy} onClick={()=>void update()}>Kiểm tra lại</button>
 </section>
}
