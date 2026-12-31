'use client'
import {CpuNotice,broadcastCpu} from './CpuNotice'
import {useEffect,useState} from 'react'
import {createClient} from '@supabase/supabase-js'
import {DEFAULT_SUPABASE_URL} from '../lib/supabase'
function notify(work=true){
 window.dispatchEvent(new Event(work?'ksnk-live':'ksnk-chat'))
 document.querySelectorAll<HTMLIFrameElement>('iframe[src^="/connect/"]').forEach(frame=>frame.contentWindow?.postMessage({type:'ksnk-live'},location.origin))
}
export default function Live({who,linked=false}:{who:string;linked?:boolean}){
 const [live,setLive]=useState(false)
 useEffect(()=>{
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if(!who)return
  if(!key){
   if(!linked||!('EventSource' in window))return
   let stream:EventSource|null=null,flush=0
   const kinds=new Set<string>()
   const connect=()=>{
    stream?.close();stream=null;setLive(false)
    if(document.hidden)return
    const source=new EventSource('/api/live/stream')
    stream=source
    source.onerror=()=>{if(source===stream)setLive(false)}
    source.onmessage=({data})=>{
     if(source!==stream)return
     if(data==='online'){setLive(true);return}
     if(data==='offline'){setLive(false);source.close();return}
     kinds.add(data)
     if(!flush)flush=window.setTimeout(()=>{
      flush=0
      if(!document.hidden){
       if(kinds.has('resource'))window.dispatchEvent(new Event('nk-resources'))
       if(kinds.has('work')||kinds.has('chat'))notify(kinds.has('work'))
      }
      kinds.clear()
     },600)
    }
   }
   connect()
   document.addEventListener('visibilitychange',connect)
   return ()=>{document.removeEventListener('visibilitychange',connect);stream?.close();stream=null;clearTimeout(flush)}
  }
  let stopped=false,timer=0,expires=0
  const client=createClient(DEFAULT_SUPABASE_URL,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  let work=false,resource=false,chat=false
  const wake=(payload:{new:Record<string,unknown>})=>{
   resource ||= payload.new.kind==='resource'
   chat ||= payload.new.kind==='chat'
   work ||= !['chat','resource'].includes(String(payload.new.kind))
   clearTimeout(timer)
   timer=window.setTimeout(()=>{
    if(stopped||document.hidden)return
    if(resource)window.dispatchEvent(new Event('nk-resources'))
    if(work||chat)notify(work)
    resource=chat=false
    work=false
   },600)
  }
  async function start(){
   const res=await fetch('/api/live',{cache:'no-store'})
   if(!res.ok||res.status===204||stopped)return
   const {token,until,id}=await res.json()
   if(!token||id!==who||stopped)return
   await client.realtime.setAuth(token)
   if(stopped)return
   expires=window.setTimeout(()=>{setLive(false);void client.removeAllChannels()},Math.max(0,until*1000-Date.now()))
   client.channel('inbox-'+id).on('postgres_changes',{event:'*',schema:'public',table:'nk_signal',filter:'person=eq.'+id},wake).on('postgres_changes',{event:'UPDATE',schema:'public',table:'nk_cpu_notice'},payload=>broadcastCpu(payload.new)).subscribe(status=>{if(!stopped)setLive(status==='SUBSCRIBED')})
  }
  void start().catch(()=>{})
  return ()=>{stopped=true;clearTimeout(timer);clearTimeout(expires);void client.removeAllChannels()}
 },[who,linked])
 return <><CpuNotice online={live}/><button className="nk-sync" onClick={()=>notify()} title="Làm mới thông báo và công việc">{live?'● Trực tuyến':'↻ Cập nhật'}</button></>
}
