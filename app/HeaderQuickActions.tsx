'use client';

import {useEffect,useRef,useState} from 'react';
import {useWorkFeed} from './WorkBoard';
import {House,NotebookPen,MessagesSquare} from 'lucide-react';
import {createPortal} from 'react-dom';

export default function HeaderQuickActions(){
 const {rows,names,open,ready,error}=useWorkFeed();
 const [expanded,setExpanded]=useState(false),[unreadOnly,setUnreadOnly]=useState(true),[kind,setKind]=useState<'all'|'task'|'reminder'>('all');
 const inboxRef=useRef<HTMLDivElement>(null),buttonRef=useRef<HTMLButtonElement>(null);
 const visible=rows.filter(row=>(!unreadOnly||row.unread>0)&&(kind==='all'||row.item.kind===kind)&&(row.unread>0||row.item.message_time)).sort((a,b)=>(b.item.message_time||'').localeCompare(a.item.message_time||''));
 const unreadThreads=new Set(rows.filter(row=>Number(row.unread)>0).map(row=>row.item.id)).size;
 const[host,setHost]=useState<HTMLElement|null>(null);
 useEffect(()=>{
  const sync=()=>setHost(document.querySelector<HTMLElement>('.app-header'));
  sync();
  const observer=new MutationObserver(sync);
  observer.observe(document.body,{childList:true,subtree:true});
  return()=>observer.disconnect();
 },[]);
 useEffect(()=>{if(!expanded)return;const outside=(e:PointerEvent)=>{if(!inboxRef.current?.contains(e.target as Node))setExpanded(false)};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'){setExpanded(false);buttonRef.current?.focus()}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',esc);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',esc)}},[expanded]);
 if(!host)return null;

 const goHome=()=>{
  const home=document.querySelector<HTMLButtonElement>('[data-module="home"]');
  if(home){home.click();window.scrollTo({top:0,behavior:'smooth'});return;}
  window.location.assign('/ngoai-khoa');
 };
 const openReminders=()=>{
  window.dispatchEvent(new CustomEvent('ksnk-open-module',{detail:'reminders'}));
 };

 return createPortal(<>
  <nav className="header-quick-actions" aria-label="Truy cập nhanh">
   <button type="button" className="header-quick-action header-home-action" onClick={goHome} title="Về trang chủ" aria-label="Trang chủ"><House size={19}/></button>
   <button type="button" className="header-quick-action header-reminder-action" onClick={openReminders} title="Mở Nhắc việc & Ghi chú" aria-label="Nhắc việc và ghi chú"><NotebookPen size={19}/></button>
   <div className="nk-header-inbox-wrap" ref={inboxRef}><button ref={buttonRef} type="button" className="header-work-inbox header-inbox-combined nk-header-inbox-toggle" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} aria-controls="nk-header-inbox-list" aria-label={'Tin nhắn, '+unreadThreads+' cuộc trao đổi chưa đọc'}><MessagesSquare size={19}/>{unreadThreads>0&&<b className="nk-header-unread">{unreadThreads>99?'99+':unreadThreads}</b>}</button>
   {expanded&&<section id="nk-header-inbox-list" className="nk-header-inbox-panel" aria-label="Danh sách tin nhắn"><div className="nk-inbox-heading"><strong>TIN NHẮN</strong><button type="button" aria-label="Đóng danh sách tin nhắn" onClick={()=>{setExpanded(false);buttonRef.current?.focus()}}>✕</button></div><div className="nk-inbox-filters"><button type="button" aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(true)}>Chưa đọc ({unreadThreads})</button><button type="button" aria-pressed={!unreadOnly} onClick={()=>setUnreadOnly(false)}>Tất cả</button><select aria-label="Loại tin nhắn" value={kind} onChange={e=>setKind(e.target.value as 'all'|'task'|'reminder')}><option value="all">Tất cả loại</option><option value="task">Giao việc</option><option value="reminder">Nhắc việc</option></select></div><div className="nk-inbox-results">{error?<p>{error}</p>:!ready?<p>Đang tải tin nhắn…</p>:!visible.length?<p>Không có tin nhắn phù hợp.</p>:visible.map(({item,unread})=><button key={item.id} type="button" className={'nk-inbox-item'+(unread>0?' is-unread':'')} onClick={()=>{setExpanded(false);open(item.id)}}><strong>{item.title||'Công việc'} {unread>0&&<span className="nk-header-unread">{unread>99?'99+':unread}</span>}</strong><span>{names[item.message_sender]||'Hệ thống'} · {item.latest_message||'Tệp đính kèm'}</span><small>{item.kind==='task'?'Giao việc':'Nhắc việc'} · {item.message_time&&new Date(item.message_time).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small></button>)}</div><a className="nk-inbox-all" href="/ngoai-khoa?inbox=all#tin-cong-viec">XEM TẤT CẢ TIN NHẮN MỚI →</a></section>}</div>
  </nav>
 </>,host);
}
