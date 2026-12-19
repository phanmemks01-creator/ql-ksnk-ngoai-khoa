'use client'
import {useEffect,useState} from 'react'
export default function MeetingReminder({who}:{who:string}){
 const [alert,show]=useState('')
 useEffect(()=>{
  let valid=true,timer=0,last=0,rows:any[]=[]
  function schedule(){
   clearTimeout(timer)
   if(!valid||document.hidden)return
   const now=Date.now(),soon=rows.find(r=>+new Date(r.starts)>now&&Date.parse(r.starts)-r.info.alarm*60000<=now)
   show(soon?soon.title+' · '+new Date(soon.starts).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'}):'')
   const next=rows.flatMap(r=>[Date.parse(r.starts),Date.parse(r.starts)-r.info.alarm*60000]).filter(t=>t>now)
   if(next.length)timer=window.setTimeout(schedule,Math.min(...next)-now+100)
  }
  const load=async(force=false)=>{
   if(document.hidden)return
   if(!force&&Date.now()-last<60000){schedule();return}
   last=Date.now()
   try{
    const res=await fetch('/api/resources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'upcoming',who}),cache:'no-store'})
    if(!res.ok){if(valid)show('');return}
    rows=(await res.json()).filter((r:any)=>r.info.alarm&&r.info.replies?.[who]!=='no')
    schedule()
   }catch{}
  }
  const resume=()=>void load(),sync=()=>void load(true)
  resume();document.addEventListener('visibilitychange',resume);window.addEventListener('nk-resources',sync)
  return()=>{valid=false;clearTimeout(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('nk-resources',sync)}
 },[who])
 return alert?<a className="meeting-alarm" role="status" href="/ngoai-khoa?work=meeting">Sắp họp · {alert}</a>:null
}
