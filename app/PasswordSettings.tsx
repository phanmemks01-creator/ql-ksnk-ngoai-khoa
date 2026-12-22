'use client';

import {activeDepartment,ksnkDepartment} from '../lib/department-catalog';
import {FormEvent,useEffect,useState} from 'react';

type DepartmentRow={legacy_id?:string;row_no:number;name:string;status:string;referenceCount:number;previousName?:string};
type GeneralSettings={unitName:string;softwareName:string;logoUrl:string};

function SettingsMessage({message,error=false}:{message:string;error?:boolean}){return message?<p className={error?'settings-message error':'settings-message'} role="status">{message}</p>:null;}

export function GeneralSettings(){
 const[form,setForm]=useState<GeneralSettings>({unitName:'BỆNH VIỆN 115',softwareName:'HỆ THỐNG QUẢN LÝ KSNK',logoUrl:''});
 const[logoFile,setLogoFile]=useState<File|null>(null);const[busy,setBusy]=useState(false);const[message,setMessage]=useState('');const[error,setError]=useState(false);
  useEffect(()=>{const load=async()=>{try{const[generalResponse,logoResponse]=await Promise.all([fetch('/api/settings/general',{cache:'no-store'}),fetch('/api/settings/logo',{cache:'no-store'})]);const result=await generalResponse.json();const logo=await logoResponse.json();if(!generalResponse.ok||!result.ok)throw new Error(result.error||'Không đọc được cài đặt');setForm({unitName:result.unitName,softwareName:result.softwareName,logoUrl:logo.ok?logo.logoUrl||'':''});}catch(reason){setError(true);setMessage(reason instanceof Error?reason.message:'Không đọc được cài đặt hệ thống');}};void load();},[]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setMessage('');setError(false);
  try{const{logoUrl:_,...settings}=form;const response=await fetch('/api/settings/general',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(settings)});const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Không lưu được cài đặt');let nextLogo=form.logoUrl;if(logoFile){const logoForm=new FormData();logoForm.append('file',logoFile);const logoResponse=await fetch('/api/settings/logo',{method:'POST',body:logoForm});const logoResult=await logoResponse.json();if(!logoResponse.ok||!logoResult.ok)throw new Error(logoResult.error||'Không lưu được logo hệ thống');nextLogo=logoResult.logoUrl||'';setLogoFile(null);}setForm({unitName:result.unitName,softwareName:result.softwareName,logoUrl:nextLogo});window.dispatchEvent(new Event('ksnk-general-settings-updated'));setMessage('Đã lưu tên hiển thị và logo.');}
  catch(reason){setError(true);setMessage(reason instanceof Error?reason.message:'Không kết nối được máy chủ');}finally{setBusy(false);}
 }
 return <section className="settings-section"><div className="settings-section-heading"><div><h4>TÊN HIỂN THỊ VÀ LOGO</h4><p className="settings-note">Tên và logo dùng chung cho toàn hệ thống. Quản lý nguồn dữ liệu tại mục Đường link báo cáo.</p></div></div><form onSubmit={submit}><div className="settings-grid"><label>Tên đơn vị<input value={form.unitName} onChange={event=>setForm(previous=>({...previous,unitName:event.target.value}))} maxLength={160} required/></label><label>Tên hệ thống phần mềm<input value={form.softwareName} onChange={event=>setForm(previous=>({...previous,softwareName:event.target.value}))} maxLength={160} required/></label><label className="wide">Logo hệ thống<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>setLogoFile(event.target.files?.[0]||null)} disabled={busy}/>{form.logoUrl&&<img className="settings-logo-preview" src={form.logoUrl} alt="Logo hiện tại"/>}<small className="settings-note">JPG, PNG hoặc WEBP, tối đa 4 MB.</small></label></div><SettingsMessage message={message} error={error}/><button className="back-btn" disabled={busy}>{busy?'ĐANG LƯU...':'LƯU CÀI ĐẶT'}</button></form></section>;
}

export function DepartmentSettings(){
 const [archive,setArchive]=useState(false),[editable,setEditable]=useState(false);
 const[rows,setRows]=useState<DepartmentRow[]>([]);const[loading,setLoading]=useState(true);const[busy,setBusy]=useState(false);const[name,setName]=useState('');const[editing,setEditing]=useState<number|null>(null);const[editName,setEditName]=useState('');const[message,setMessage]=useState('');const[error,setError]=useState(false);
 async function load(){
  setLoading(true);
  try{const response=await fetch('/api/settings/departments',{cache:'no-store'});const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Không đọc được danh sách bộ phận');const catalog=(result.catalog?.length?result.catalog:(result.departments||[]).map((department:string,index:number)=>({row_no:-(index+1),name:department,status:'Hoạt động',referenceCount:result.referenceCounts?.[department]||0})));setRows(catalog);setEditable(result.editable===true);setError(false);}
  catch(reason){setError(true);setMessage(reason instanceof Error?reason.message:'Không đọc được danh sách bộ phận');}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 async function mutate(action:string,body:Record<string,unknown>){
  setBusy(true);setMessage('');setError(false);
  try{const response=await fetch('/api/settings/departments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})});const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Không lưu được bộ phận');setMessage(result.message||'Đã cập nhật danh mục bộ phận.');setEditing(null);setName('');setEditName('');setQuery('');if(action==='add')setArchive(false);await load();}
  catch(reason){setError(true);setMessage(reason instanceof Error?reason.message:'Không kết nối được máy chủ');}finally{setBusy(false);}
 }
 async function add(event:FormEvent<HTMLFormElement>){event.preventDefault();if(name.trim())await mutate('add',{name:name.trim()});}
 function beginEdit(row:DepartmentRow){setEditing(row.row_no);setEditName(row.name);setMessage('');setError(false);}
 const active=rows.filter(row=>ksnkDepartment(row.name)&&activeDepartment(row.status));
 const historical=rows.filter(row=>!ksnkDepartment(row.name)||!activeDepartment(row.status));
 const [query,setQuery]=useState('')
 const fold=(v:string)=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').trim()
 const visible=(archive?historical:active).filter(r=>fold([r.legacy_id,r.name,r.previousName].join(' ')).includes(fold(query)))
 const switchList=(old:boolean)=>{setArchive(old);setQuery('');setEditing(null)}

 return <section className="settings-section department-settings"><div className="dept-header"><div><small>QUẢN TRỊ · DANH MỤC</small><h1>Danh mục bộ phận</h1>
 <p>Danh sách sử dụng gồm các bộ phận KSNK đang hoạt động. Tra cứu tên trước đây trong danh mục cũ.</p></div>
 {editable&&<details className="dept-add"><summary>+ Thêm bộ phận</summary>
 <form className="department-add-form" onSubmit={add}><label>Tên bộ phận mới<input value={name} onChange={event=>setName(event.target.value)} placeholder="Ví dụ KSNK - Tổ Dụng cụ" maxLength={120} required/></label>
 <button type="submit" className="add-btn" disabled={busy||!name.trim()}>Lưu bộ phận</button></form></details>}</div>
 <div className="dept-tools">
 <div role="group" aria-label="Danh mục bộ phận"><button disabled={editing!==null||busy} aria-pressed={!archive} onClick={()=>switchList(false)}>Đang sử dụng ({active.length})</button>
 <button disabled={editing!==null||busy} aria-pressed={archive} onClick={()=>switchList(true)}>Danh mục cũ ({historical.length})</button></div>
 <input aria-label="Tìm bộ phận" disabled={editing!==null} type="search" placeholder="Tìm mã, tên hoặc tên cũ…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
 <SettingsMessage message={message} error={error}/>{loading?<p>Đang tải danh mục bộ phận...</p>:<div className="table-wrap department-settings-table"><table><thead><tr><th>Mã bộ phận</th><th>Tên bộ phận</th><th>Trạng thái</th><th>Nhân sự liên quan</th><th>Thao tác</th></tr></thead><tbody>{visible.length?visible.map(row=><tr key={row.row_no}><td><strong>{row.legacy_id||'—'}</strong></td><td>{editing===row.row_no?<input className="department-edit-input" value={editName} onChange={event=>setEditName(event.target.value)} maxLength={120}/>:<b>{row.name}</b>}{row.previousName&&<small className="department-previous-name">Tên trước: {row.previousName}</small>}</td><td><span className={row.status==='Hoạt động'?'department-active':'department-inactive'}>{archive&&activeDepartment(row.status)?'Ngoài danh sách chọn':row.status}</span></td><td>{row.referenceCount||0}</td><td className="actions-cell">{editable&&activeDepartment(row.status)&&editing===row.row_no?<><button type="button" className="edit-btn" disabled={busy} onClick={()=>mutate('edit',{oldName:row.name,newName:editName.trim()})}>LƯU TÊN</button><button type="button" className="filter-reset" onClick={()=>setEditing(null)}>HỦY</button></>:editable&&activeDepartment(row.status)?<><button type="button" className="edit-btn" disabled={busy||editing!==null} onClick={()=>beginEdit(row)}>SỬA TÊN</button>{!archive&&row.legacy_id&&!busy&&editing===null&&<a className="edit-btn" aria-label={'Báo cáo · '+row.name} href={'/ngoai-khoa/bo-phan?report='+encodeURIComponent(row.legacy_id)}>Báo cáo</a>}{!archive&&!row.legacy_id&&<button type="button" disabled={busy||editing!==null} onClick={()=>mutate('registerReport',{name:row.name})}>Cấp mã báo cáo</button>}<button type="button" className="danger" disabled={busy||editing!==null} onClick={()=>{if(window.confirm(`Xóa bộ phận "${row.name}" khỏi danh sách lựa chọn?`))void mutate('delete',{name:row.name});}}>Gỡ khỏi danh sách</button></>:<span className="muted">Đã lưu lịch sử</span>}</td></tr>):<tr><td colSpan={5} className="empty-cell">{query?'Không tìm thấy bộ phận phù hợp.':'Chưa có bộ phận trong nhóm này.'}</td></tr>}</tbody></table></div>}</section>;
}

export default function PasswordSettings(){
 const[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[done,setDone]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=event.currentTarget;setBusy(true);setMessage('');
  const fields=new FormData(form);
  try{const response=await fetch('/api/settings/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(fields))});const result=await response.json();if(!response.ok)throw new Error(result.error||'Không đổi được mật khẩu');form.reset();setDone(true);setMessage('Đã đổi mật khẩu. Các phiên đăng nhập cũ đã hết hiệu lực. Vui lòng đăng nhập bằng mật khẩu mới.');}
  catch(reason){setMessage(reason instanceof Error?reason.message:'Không kết nối được máy chủ');}finally{setBusy(false);}
 }
 return <div className="settings-stack"><section className="settings-section"><h4>ĐỔI MẬT KHẨU QUẢN TRỊ</h4><p className="settings-note">Mật khẩu mới áp dụng ngay, không cần triển khai lại Vercel.</p><form onSubmit={submit}><div className="settings-grid"><label>Mật khẩu hiện tại<input name="currentPassword" type="password" autoComplete="current-password" required disabled={busy||done}/></label><label>Mật khẩu mới<input name="newPassword" type="password" autoComplete="new-password" minLength={12} required disabled={busy||done}/></label><label>Xác nhận mật khẩu mới<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required disabled={busy||done}/></label></div><p role="status">{message}</p>{done?<a href="/">ĐĂNG NHẬP LẠI</a>:<button className="back-btn" disabled={busy}>{busy?'ĐANG LƯU...':'LƯU MẬT KHẨU MỚI'}</button>}</form></section></div>;
}
