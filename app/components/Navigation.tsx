'use client'
import { Fragment, useEffect, useRef } from 'react'
import { LazyMotion, domAnimation, m, useReducedMotion } from 'framer-motion'
import { LayoutDashboard, ListChecks, NotebookPen, TriangleAlert, CalendarDays, ClipboardCheck,
  ChartNoAxesCombined, Users, Gauge, Settings2, Bell, PanelLeft, ShieldPlus, X,
  MessageCircleMore, UserRoundCog, ShieldCheck, Wifi, WifiOff, ArrowUpRight } from 'lucide-react'
import {menuLabels, type MenuItem} from '../../lib/menu'
import {grouped,groupOf,sections} from '../../lib/navigation'
import {Button} from './ui/button'

const icons = {home:LayoutDashboard,tasks:ListChecks,reminders:NotebookPen,violations:TriangleAlert,
 plans:CalendarDays,checklists:ClipboardCheck,reports:ChartNoAxesCombined,staff:Users,kpi:Gauge,settings:Settings2,alerts:Bell}
export const titles = {home:'Tổng quan',tasks:'Giao việc',reminders:'Nhắc việc',violations:'Vi phạm và sự cố',
 plans:'Kế hoạch',checklists:'Bảng kiểm giám sát',reports:'Báo cáo',staff:'Nhân sự',kpi:'Đánh giá KPI',settings:'Cài đặt',alerts:'Cảnh báo'}
type Key = keyof typeof titles
export type Utility='meeting'|'document'|'chat'|'account'|'admin'|'permissions'|'departments'
const tools=[
 ['meeting','Lịch họp',CalendarDays],['document','Kho tài liệu',NotebookPen],['chat','Trao đổi',MessageCircleMore],
 ['departments','Danh mục bộ phận',Users],['admin','Quản lý tài khoản',UserRoundCog],['permissions','Phân quyền',ShieldCheck]
] as const
type Props = {
  utility?:Utility;unread?:number
  menu:MenuItem[]; active:Key|null; open:boolean; toggle:(v:boolean)=>void; onSelect:(key:Key)=>void
  settings:{softwareName:string;unitName:string;logoUrl:string}; connected:boolean|null; admin:boolean; name:string
}
export function Navigation({utility,unread,menu,active,open,toggle,onSelect,settings,connected,admin,name}:Props){
 const trigger=useRef<HTMLButtonElement>(null)
 const panel=useRef<HTMLElement>(null)
 const reduce=useReducedMotion()
 const ordered=grouped(menu)
 useEffect(()=>{
  if(open)panel.current?.querySelector('nav [aria-current="page"]')?.scrollIntoView({block:'nearest'})
 },[active,utility,open])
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
   <nav aria-label="Nghiệp vụ">
    {sections.map((section,index)=>{
      const modules=ordered.filter(item=>groupOf(item.key)===index)
      const links=index===4?tools.slice(0,3):index===5&&admin?tools.slice(3):[]
      if(!modules.length&&!links.length)return null
      const extras=links.map(([key,label,Icon])=><a key={key} data-module={key} aria-current={utility===key?'page':undefined} href={key==='departments'?'/ngoai-khoa/bo-phan':'/ngoai-khoa?work='+key}><Icon size={19}/><span>{label}</span></a>)
      return <Fragment key={section.label}><p>{section.label}</p>
       {index===5&&extras}
       {modules.map(item=>{
        const Icon=icons[item.key],selected=!utility&&(active||'home')===item.key
        const label=menuLabels[item.key]===item.label?titles[item.key]:item.label
        return <Fragment key={item.key}>
         <button type="button" data-module={item.key} aria-current={selected?'page':undefined} onClick={()=>onSelect(item.key)}>
          {selected&&<m.i className="rail-active" layoutId="menu-highlight" transition={{duration:reduce?0:.18}}/>}
          <Icon size={19}/><span>{label}</span>
         </button>
         {item.key==='home'&&<button type="button" data-module="alerts" aria-current={active==='alerts'?'page':undefined} onClick={()=>onSelect('alerts')}>
          {active==='alerts'&&<m.i className="rail-active" layoutId="menu-highlight"/>}<Bell size={19}/><span>Cảnh báo</span>
          {!!unread&&<b className="unread-count" aria-label={unread+' chưa đọc'}>{unread}</b>}
         </button>}
        </Fragment>
       })}
       {index===4&&extras}
      </Fragment>
    })}
   </nav>
   {!utility&&   <div className={'rail-status '+(connected===false?'offline':'')} role="status">{connected===false?<WifiOff size={16}/>:<Wifi size={16}/>}{connected===null?'Đang kiểm tra…':connected?'Đã kết nối dữ liệu':'Chưa kết nối dữ liệu'}</div>}
  </aside>
 </LazyMotion>
}
export function AlertsSummary({items,open}:{items:{target:Key;count:number;label:string}[];open:(key:Exclude<Key,'home'>)=>void}){
 return <div className="alert-kpis">{items.map(({target,count,label})=>{
  const Icon=icons[target]
  return <button key={target} data-kind={target} onClick={()=>target!=='home'&&open(target)}><i><Icon size={22}/></i><span>{label}<b>{count}</b></span><ArrowUpRight size={16}/></button>
 })}</div>
}
