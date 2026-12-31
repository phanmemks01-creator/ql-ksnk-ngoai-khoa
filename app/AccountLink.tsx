'use client'
import {useState,useEffect} from 'react'
export default function AccountLink(){
 const [busy,lock]=useState(false),[note,set]=useState('')

 useEffect(()=>{const msg=sessionStorage.getItem('nk-link-status');if(msg){set(msg);sessionStorage.removeItem('nk-link-status')}},[])
 return <details open={!!note||undefined} className="scope-board" style={{padding:16,marginBottom:14,background:"white",borderRadius:12,color:"#183859"}}><summary style={{cursor:"pointer",fontWeight:700}}>Liên kết email để nhận thông báo trực tiếp</summary>
 <p>Giữ nguyên tài khoản nội bộ. Dùng email đã xác minh để đăng nhập qua Supabase và nhận tin trực tiếp. Sau khi hết phiên trực tiếp, đăng nhập lại bằng email.</p>
 {!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY&&<p role="status">Thông báo đang cập nhật theo chu kỳ. Kết nối trực tiếp đang chờ cấu hình Realtime.</p>}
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
