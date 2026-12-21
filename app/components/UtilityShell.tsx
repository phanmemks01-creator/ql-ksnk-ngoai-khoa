'use client'
import {menuOverlay} from '../../lib/navigation'
import {useEffect,useState,type ReactNode} from 'react'
import {Navigation,type Utility} from './Navigation'
import {defaultMenu,normalizeMenu,type MenuItem} from '../../lib/menu'

export default function UtilityShell({section,admin,manager,name,children}:{section:Utility;admin:boolean;manager:boolean;name:string;children:ReactNode}){
 const [open,toggle]=useState(false)
 const [menu,setMenu]=useState<MenuItem[]>(defaultMenu)
 const [settings,brand]=useState({unitName:'Bệnh viện Ngoại khoa 115 Nghệ An',softwareName:'Khoa Kiểm soát nhiễm khuẩn',logoUrl:''})
 useEffect(()=>{
  const media=matchMedia(menuOverlay)
  const sync=()=>toggle(!media.matches)
  sync()
  media.addEventListener('change',sync)
  try{
   if(localStorage.getItem('nk.mode')==='dark')document.documentElement.dataset.mode='dark'
   const snapshot=JSON.parse(sessionStorage.getItem('nk.appearance')||'null')
   if(snapshot?.menu)setMenu(normalizeMenu(snapshot.menu))
   if(snapshot?.settings&&manager)brand(snapshot.settings)
  }catch{/* Fall back to the public brand if browser storage is unavailable. */}
  return ()=>media.removeEventListener('change',sync)
 },[manager])
 return <div className={'app-shell utility-shell '+(open?'menu-is-open':'menu-is-closed')}>
  <Navigation menu={menu.filter(x=>manager||x.key!=='settings')} active={null} utility={section} admin={admin} name={name} settings={settings} connected={null} open={open} toggle={toggle}
   onSelect={key=>location.assign('/ngoai-khoa'+(key==='home'?'':'?module='+key))}/>
  <div className="app-main" data-module-view={section}>{children}</div>
 </div>
}
