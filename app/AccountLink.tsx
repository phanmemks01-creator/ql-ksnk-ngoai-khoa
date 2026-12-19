'use client'
import {useState} from 'react'
export default function AccountLink(){
 const [busy,lock]=useState(false),[note,set]=useState('')
 if(!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)return null
 return <details className="scope-board"><summary>Liên kết email để nhận thông báo trực tiếp</summary>
 <p>Giữ nguyên tài khoản nội bộ. Dùng email đã xác minh để đăng nhập qua Supabase và nhận tin trực tiếp. Sau khi hết phiên trực tiếp, đăng nhập lại bằng email.</p>
 <form className="scope-tabs" onSubmit={async e=>{
 e.preventDefault()
 const form=e.currentTarget,mode=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value
 if(!mode||mode==='unlink'&&!confirm('Dừng đăng nhập bằng email đã liên kết?'))return
 lock(true)
 try{
 const res=await fetch('/api/live',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...Object.fromEntries(new FormData(form)),mode})})
 const v=await res.json()
 if(!res.ok)set(v.error)
 else if(v.registered){form.reset();set('Kiểm tra email xác nhận, sau đó quay lại và bấm Liên kết.')}
 else location.reload()
 }catch{set('Kiểm tra kết nối.')}finally{lock(false)}
 }}>
 <input required type="password" autoComplete="current-password" name="password" placeholder="Mật khẩu nội bộ"/>
 <input type="email" name="email" autoComplete="email" placeholder="Email cá nhân"/>
 <input name="secret" type="password" autoComplete="new-password" placeholder="Mật khẩu Supabase"/>
 <button disabled={busy} value="link">Liên kết</button><button disabled={busy} value="register">Đăng ký và gửi xác nhận</button><button disabled={busy} value="unlink">Hủy liên kết</button>
 </form><p role="status">{note}</p></details>
}
