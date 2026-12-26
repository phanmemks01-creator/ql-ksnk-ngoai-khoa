'use client';
import {useEffect,useRef,useState} from 'react';
import './work-checklist.css';
import {collectWorkChecklistDraft,type WorkChecklistItem} from '../lib/work-checklist-draft';
export type {WorkChecklistItem} from '../lib/work-checklist-draft';
type Item=WorkChecklistItem;
type Result={items?:Item[];item?:Item;canEdit?:boolean;disabled?:boolean;error?:string};
async function request(thread:string,op:string,params:Record<string,unknown>={},signal?:AbortSignal):Promise<Result>{
 const r=await fetch('/api/work-checklist',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal,body:JSON.stringify({thread,op,...params})});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Không tải được danh sách kiểm tra.');return data;
}
export default function WorkChecklist({threadId,locked=false,draftMode=false,draft=[],onDraftChange}:{threadId:string;locked?:boolean;draftMode?:boolean;draft?:Item[];onDraftChange?:(items:Item[])=>void}){
 const [savedItems,setItems]=useState<Item[]>([]),[canEdit,setCanEdit]=useState(false),[error,setError]=useState(''),[loading,setLoading]=useState(false),[disabled,setDisabled]=useState(false);
 const [group,setGroup]=useState('Danh sách kiểm tra #1'),[label,setLabel]=useState(''),[revision,reload]=useState(0),[editing,setEditing]=useState(''),[editLabel,setEditLabel]=useState(''),[editGroup,setEditGroup]=useState(''),[busy,setBusy]=useState(false);
 const current=useRef(threadId),pending=useRef(false),sectionRef=useRef<HTMLElement>(null);current.current=threadId;
 const [draftNotice,setDraftNotice]=useState('');
 useEffect(()=>{
  setItems([]);setCanEdit(false);setError('');setDraftNotice('');setDisabled(false);setLoading(Boolean(threadId));setEditing('');setGroup('Danh sách kiểm tra #1');setLabel('');
  if(!threadId)return;
  const controller=new AbortController();
  request(threadId,'list',{},controller.signal).then(result=>{if(controller.signal.aborted)return;setItems(result.items||[]);setCanEdit(Boolean(result.canEdit));setDisabled(Boolean(result.disabled));})
  .catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Không tải được Checklist.')})
  .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[threadId,revision]);
 const items=draftMode?draft:savedItems;
 const editable=(draftMode?Boolean(onDraftChange):canEdit)&&!locked&&!loading;
 const groups=[...new Set(items.map(x=>x.group_name))];
 const done=items.filter(x=>x.completed_at).length;
 async function change(op:string,params:Record<string,unknown>){
  if(!editable||pending.current)return false;
  if(draftMode&&onDraftChange){
   setError('');setDraftNotice('');
   if(op==='add'){
    if(items.length>=200){setError('Tối đa 200 nội dung kiểm tra.');return false;}
    onDraftChange([...items,{id:String(params.id),group_name:String(params.group).trim(),label:String(params.label).trim(),completed_at:null}]);return true;
   }
   if(op==='delete'){onDraftChange(items.filter(x=>x.id!==params.id));return true;}
   if(op==='edit'){onDraftChange(items.map(x=>x.id===params.id?{...x,group_name:String(params.group).trim(),label:String(params.label).trim()}:x));return true;}
   if(op==='toggle'){onDraftChange(items.map(x=>x.id===params.id?{...x,completed_at:params.done?new Date().toISOString():null,completed_name:null}:x));return true;}
   return false;
  }
  const target=threadId;pending.current=true;setBusy(true);setError('');
  try{
   const r=await request(target,op,params);if(current.current!==target)return false;
   if(r.disabled){setDisabled(true);return false;}
   if(r.item){const item=r.item;setItems(old=>op==='delete'?old.filter(x=>x.id!==item.id):op==='add'&&!old.some(x=>x.id===item.id)?[...old,item]:old.map(x=>x.id===item.id?item:x));}
   return true;
  }catch(e){if(current.current===target)setError(e instanceof Error?e.message:'Không lưu được Checklist.');return false;}
  finally{pending.current=false;setBusy(false)}
 }
 async function add(){if(!label.trim()||!group.trim())return;const ok=await change('add',{id:crypto.randomUUID(),group,label});if(ok)setLabel('')}
 function saveDraft(){if(!editable||!draftMode||!onDraftChange||!sectionRef.current)return;try{const next=collectWorkChecklistDraft(sectionRef.current,items);onDraftChange(next);setEditing('');setLabel('');setError('');setDraftNotice(next.length?'Đã ghi nhận '+next.length+' nội dung trong bản nháp. Bấm LƯU DỮ LIỆU để lưu chính thức cùng tác vụ.':'Chưa có mục kiểm tra cần lưu.');}catch(e){setError(e instanceof Error?e.message:'Không ghi nhận được Checklist.');}}
 if(disabled)return null;
 return <section ref={sectionRef} className="work-checklist" aria-label="Danh sách kiểm tra công việc">
  <div className="wc-head"><strong>Danh sách kiểm tra</strong><span>{done}/{items.length} hoàn thành · {items.length?Math.round(done/items.length*100):0}%</span></div>
  <progress max={items.length||1} value={done} aria-label="Tiến độ danh sách kiểm tra"/>
  {draftMode?<p className="wc-note">Thêm và lưu danh sách kiểm tra ngay khi tạo mới. Khi lưu tác vụ, các nội dung đang nhập cũng được lưu cùng.</p>:!threadId?<p className="wc-note">Đang chờ liên kết tác vụ để tải Checklist.</p>:null}
  {loading&&<p role="status" className="wc-note">Đang tải danh sách kiểm tra…</p>}
  {error&&<p role="alert" className="wc-error">{error} <button type="button" disabled={busy} onClick={()=>reload(n=>n+1)}>Tải lại</button></p>}
  {!loading&&(threadId||draftMode)&&!error&&!items.length&&<p className="wc-note">Chưa có nội dung kiểm tra.</p>}
  {groups.map(g=>{const rows=items.filter(x=>x.group_name===g);return <div className="wc-group" key={g}><div className="wc-group-title">{g}<span>{rows.filter(x=>x.completed_at).length}/{rows.length}</span></div>{rows.map(item=><div className="wc-item" key={item.id}>
   {editing===item.id?<div className="wc-edit" data-checklist-draft-edit={draftMode?'true':undefined} data-checklist-draft-edit-id={draftMode?item.id:undefined}><input data-checklist-edit-group aria-label="Tên danh sách" disabled={!editable||busy} maxLength={180} value={editGroup} onChange={e=>{setEditGroup(e.target.value);setDraftNotice('')}}/><textarea data-checklist-edit-label aria-label="Nội dung kiểm tra" disabled={!editable||busy} maxLength={1000} value={editLabel} onChange={e=>{setEditLabel(e.target.value);setDraftNotice('')}}/><button type="button" disabled={!editable||busy||!editLabel.trim()||!editGroup.trim()} onClick={async()=>{if(await change('edit',{id:item.id,label:editLabel,group:editGroup}))setEditing('')}}>Lưu</button><button type="button" disabled={!editable||busy} onClick={()=>setEditing('')}>Hủy</button></div>:<>
    <label className="wc-check"><input type="checkbox" checked={Boolean(item.completed_at)} disabled={!editable||busy} onChange={e=>void change('toggle',{id:item.id,done:e.target.checked})}/><span className={item.completed_at?'wc-done':''}>{item.label}{item.completed_at&&<small>{draftMode?'Đã đánh dấu — lưu cùng tác vụ':(item.completed_name||'Đã hoàn thành')+' · '+new Date(item.completed_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small>}</span></label>
    {editable&&<div className="wc-actions"><button type="button" disabled={busy} onClick={()=>{setEditing(item.id);setEditGroup(item.group_name);setEditLabel(item.label);setDraftNotice('')}}>Sửa</button><button type="button" disabled={busy} onClick={()=>{if(window.confirm('Xóa nội dung kiểm tra này?'))void change('delete',{id:item.id})}}>Xóa</button></div>}</>}
   </div>)}</div>})}
  {editable&&<div className="wc-add">
   <label>Tên danh sách<input data-checklist-draft-group={draftMode?'true':undefined} aria-label="Tên danh sách mới hoặc có sẵn" list={'wc-groups-'+threadId} value={group} maxLength={180} onChange={e=>{setGroup(e.target.value);setDraftNotice('')}}/></label>
   <datalist id={'wc-groups-'+threadId}>{groups.map(g=><option key={g} value={g}/>)}</datalist>
   <label>Nội dung kiểm tra<input data-checklist-draft-input={draftMode?'true':undefined} aria-label="Nội dung kiểm tra mới" value={label} maxLength={1000} onChange={e=>{setLabel(e.target.value);setDraftNotice('')}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void add()}}} placeholder="Nhập một bước cần thực hiện"/></label>
   <button type="button" className="wc-primary" disabled={busy||!label.trim()||!group.trim()} onClick={()=>void add()}>+ Thêm nội dung</button>
  </div>}
  {draftMode&&editable&&<div className="wc-draft-footer"><button type="button" className="wc-draft-save" disabled={busy||(!items.length&&!label.trim())} onClick={saveDraft}>Lưu danh sách kiểm tra (bản nháp)</button>{draftNotice&&<span role="status">{draftNotice}</span>}</div>}
  {!editable&&threadId&&!loading&&!error&&<small className="wc-note">Chỉ xem · Checklist không thay đổi trạng thái tác vụ.</small>}
 </section>
}
