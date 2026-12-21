'use client'
import { Fragment, useEffect, useRef } from 'react'
import { LazyMotion, domAnimation, m, useReducedMotion } from 'framer-motion'
import { LayoutDashboard, ListChecks, NotebookPen, TriangleAlert, CalendarDays, ClipboardCheck,
  ChartNoAxesCombined, Users, Gauge, Settings2, Bell, PanelLeft, ShieldPlus, X,
  MessageCircleMore, UserRoundCog, ShieldCheck, Wifi, WifiOff, ArrowUpRight } from 'lucide-react'
import {menuLabels, type MenuItem} from '../../lib/menu'
import {Button} from './ui/button'

const icons = {home:LayoutDashboard,tasks:ListChecks,reminders:NotebookPen,violations:TriangleAlert,
 plans:CalendarDays,checklists:ClipboardCheck,reports:ChartNoAxesCombined,staff:Users,kpi:Gauge,settings:Settings2,alerts:Bell}
export const titles = {home:'Tổng quan',tasks:'Giao việc',reminders:'Nhắc việc',violations:'Lỗi đột xuất & vi phạm',
 plans:'Kế hoạch tuần, tháng',checklists:'Bảng kiểm giám sát',reports:'Báo cáo mới',staff:'Nhân sự & hợp đồng',kpi:'KPI 100 điểm',settings:'Cài đặt',alerts:'Danh sách cảnh báo'}
type Key = keyof typeof titles
type Props = {
  menu:MenuItem[]; active:Key|null; open:boolean; toggle:(v:boolean)=>void; onSelect:(key:Key)=>void
  settings:{softwareName:string;unitName:string;logoUrl:string}; connected:boolean|null; admin:boolean; name:string
}
export function Navigation({menu,active,open,toggle,onSelect,settings,connected,admin,name}:Props){
 const trigger=useRef<HTMLButtonElement>(null)
 const panel=useRef<HTMLElement>(null)
 const reduce=useReducedMotion()
 useEffect(()=>{
   if(!open||!matchMedia('(max-width:900px)').matches)return
   const node=panel.current
   node?.querySelector<HTMLButtonElement>('.rail-close')?.focus()
   const key=(e:KeyboardEvent)=>{
     if(e.key==='Escape'){toggle(false);trigger.current?.focus()}
     if(e.key==='Tab'){
       const targets=Array.from(node?.querySelectorAll<HTMLElement>('button,a')||[])
       const first=targets[0],last=targets[targets.length-1]
       if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
       if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
     }
   }
   document.addEventListener('keydown',key)
   return ()=>document.removeEventListener('keydown',key)
 },[open,toggle])
 return <LazyMotion features={domAnimation}>
  <header className="app-header workspace-head">
    <Button ref={trigger} variant="ghost" size="icon" aria-controls="rail" aria-expanded={open} aria-label={open?'Thu gọn thanh menu':'Mở thanh menu'} onClick={()=>toggle(!open)}><PanelLeft size={20}/></Button>
    <div className="head-brand"><strong>{settings.unitName==='BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN'?'Bệnh viện Ngoại khoa 115 Nghệ An':settings.unitName}</strong><span>{settings.softwareName==='HỆ THỐNG QUẢN LÝ KSNK'?'Khoa Kiểm soát nhiễm khuẩn':settings.softwareName}</span></div>
    <a className="account" href="/ngoai-khoa?work=account" aria-label={'Tài khoản của '+name} title={name+' · Tài khoản'}>
     <b>{name.trim().split(/\s+/).slice(-2).map(word=>word[0]).join('').toUpperCase()}</b><span>{name}</span>
    </a>
  </header>
  {open&&<div className="rail-scrim" onClick={()=>toggle(false)}/>}
  <aside className="rail" id="rail" ref={panel} aria-label="Thanh menu chính" inert={!open}>
   <div className="rail-brand">
    {settings.logoUrl?<img src={settings.logoUrl} alt="Logo bệnh viện"/>:<i><ShieldPlus strokeWidth={2.2} size={25}/></i>}
    <div>KSNK <strong>115</strong><small>NGOẠI KHOA NGHỆ AN</small></div>
    <Button className="rail-close" variant="ghost" size="icon" aria-label="Đóng menu" onClick={()=>toggle(false)}><X size={19}/></Button>
   </div>
   <nav aria-label="Nghiệp vụ"><p>Điều hành</p>
    {menu.map(item=>{
     const Icon=icons[item.key], selected=(active||'home')===item.key
     const label=menuLabels[item.key]===item.label?titles[item.key]:item.label
     return <Fragment key={item.key}>
      {admin&&item.key==='settings'&&<><p>Quản trị</p><a href="/ngoai-khoa/bo-phan"><Users size={19}/><span>Cài đặt tên bộ phận</span></a></>}
     <button type="button" data-module={item.key} aria-current={selected?'page':undefined} onClick={()=>onSelect(item.key)}>
      {selected&&<m.i className="rail-active" layoutId="menu-highlight" transition={{duration:reduce?0:.18}}/>}
      <Icon size={19}/><span>{label}</span>
     </button>
     {item.key==='home'&&<button type="button" data-module="alerts" aria-current={active==='alerts'?'page':undefined} onClick={()=>onSelect('alerts')}>
      {active==='alerts'&&<m.i className="rail-active" layoutId="menu-highlight"/>}<Bell size={19}/><span>Danh sách cảnh báo</span>
     </button>}</Fragment>
    })}
    <p>Phối hợp</p>
    <a href="/ngoai-khoa?work=meeting"><CalendarDays size={19}/>Lịch họp</a>
    <a href="/ngoai-khoa?work=document"><NotebookPen size={19}/>Kho tài liệu</a>
    <a href="/ngoai-khoa?work=chat"><MessageCircleMore size={19}/>Trao đổi</a>
    {admin&&<><p>Tài khoản và quyền</p><a href="/ngoai-khoa?work=admin"><UserRoundCog size={19}/>Quản trị nhân viên</a><a href="/ngoai-khoa?work=permissions"><ShieldCheck size={19}/>Ma trận cấp quyền</a></>}
   </nav>
   <div className={'rail-status '+(connected===false?'offline':'')} role="status">{connected===false?<WifiOff size={16}/>:<Wifi size={16}/>}{connected===null?'Đang kiểm tra…':connected?'Đã kết nối dữ liệu':'Chưa kết nối dữ liệu'}</div>
  </aside>
 </LazyMotion>
}
export function AlertsSummary({items,open}:{items:{target:Key;count:number;label:string}[];open:(key:Exclude<Key,'home'>)=>void}){
 return <div className="alert-kpis">{items.map(({target,count,label})=>{
  const Icon=icons[target]
  return <button key={target} data-kind={target} onClick={()=>target!=='home'&&open(target)}><i><Icon size={22}/></i><span>{label}<b>{count}</b></span><ArrowUpRight size={16}/></button>
 })}</div>
}
