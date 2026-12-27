'use client'
import {useState,useEffect,useMemo} from 'react'
import {reportDocument} from '../lib/report-document'
import {buildReport} from '../lib/staff-supervision'
import {useWorkFeed} from './WorkBoard'
import './today115.css'
const html="<!doctype html><html lang=\"vi\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<style>*{box-sizing:border-box}body{margin:0;font:14px/1.5 Arial;color:#112e50;background:#f1f5fb}header{background:linear-gradient(110deg,#0c2748,#123e6b);color:white;border-radius:14px;padding:18px}small{color:#89ddff;letter-spacing:1px}h2{margin:5px 0 12px;font-size:22px}form,nav,#cards{display:flex;align-items:end;gap:9px;flex-wrap:wrap}input,button{display:block;padding:10px;border:1px solid #d2dfee;background:white;color:#12345a;border-radius:8px;font:inherit}button{cursor:pointer;font-weight:bold}button.active,#cards div:first-child{background:#096add;color:white;border-color:#096add}nav,#cards,section{margin:12px 0}#cards div,section{padding:13px;background:white;border-radius:12px}#cards div{flex:1;min-width:110px}strong{display:block;font-size:23px}section{overflow:auto}table{width:100%;border-collapse:collapse}td,th{text-align:right;padding:8px;border-bottom:1px solid #e5edf8;white-space:nowrap}td:first-child,th:first-child{text-align:left}th{background:#edf4ff}.bar{display:grid;grid-template-columns:32% 1fr 48px;align-items:center;gap:10px;margin:9px 0;overflow-wrap:anywhere}.bar i{background:#1171d9;border-radius:4px;height:14px}h3{margin:0 0 8px}</style>\n<header><small>KSNK 115　 /　 TỔ GIÁM SÁT</small><h2>Hiệu suất giám sát nhân viên</h2>\n<form><label>Từ ngày<input id=\"from\" type=\"date\" required></label><label>Đến ngày<input id=\"to\" type=\"date\" required></label><button class=\"active\">Xem báo cáo</button><button type=\"button\" id=\"today\">Hôm nay</button></form></header>\n<nav><button>Người giám sát</button><button>Nhân viên được đánh giá</button></nav><div id=\"cards\"></div><section id=\"plot\"></section><section id=\"grid\"></section>\n<script>\nconst p=window.REPORT_DATA,$=s=>document.querySelector(s),tabs=document.querySelectorAll('nav button')\nfunction el(parent,tag,txt){const n=document.createElement(tag);n.textContent=txt??'';parent.appendChild(n);return n}\n$('#from').value=p.from;$('#to').value=p.to\nif(p.fixed) $('form').hidden=true\nif(p.fixed) $('form').style.display='none'\n$('form').onsubmit=e=>{e.preventDefault();if($('#from').value>$('#to').value)return alert('Kiểm tra lại kỳ báo cáo');window.KSNK.load($('#from').value,$('#to').value)}\n$('#today').onclick=()=>{const d=new Date(Date.now()+25200000).toISOString().slice(0,10);window.KSNK.load(d,d)}\nfunction draw(i){\n tabs.forEach((b,j)=>b.classList.toggle('active',i===j))\n const rows=p.data.groups[i],sum=k=>rows.reduce((a,r)=>a+r[k],0),a=sum(2),b=sum(3)\n const cards=$('#cards'),plot=$('#plot'),grid=$('#grid')\n ;[cards,plot,grid].forEach(x=>x.replaceChildren())\n ;[['Số phiếu',sum(1)],['Tiêu chí đạt',a],['Không đạt',b],['Tỷ lệ đạt',a+b?(100*a/(a+b)).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—']].forEach(([label,n])=>el(el(cards,'div',label),'strong',n))\n el(plot,'h3','Số phiếu · '+p.from.split('-').reverse().join('/')+' – '+p.to.split('-').reverse().join('/'))\n if(!rows.length){el(plot,'p','Chưa có phiếu trong kỳ và phạm vi được xem.');return}\n const max=Math.max(1,...rows.map(r=>r[1])),table=el(grid,'table'),head=el(table,'tr')\n ;['Họ tên','Số phiếu','Đạt','Không đạt','Tỷ lệ đạt'].forEach(t=>el(head,'th',t))\n rows.forEach(r=>{let bar=el(plot,'div');bar.className='bar';el(bar,'span',r[0]);el(bar,'i').style.width=100*r[1]/max+'%';el(bar,'b',r[1]);let tr=el(table,'tr');r.forEach(v=>el(tr,'td',v))})\n}\ntabs.forEach((b,i)=>b.onclick=()=>draw(i));draw(p.start||0)\n</script></html>"
const defaults={monitor:'supervisor',cssd:'hour',meetings:true,work:true,alerts:true}
export function useTodayOptions(){
 const {who}=useWorkFeed()
 const key='ksnk.home.115.'+who
 const [options,set]=useState(defaults)
 useEffect(()=>{
  const read=()=>{try{set({...defaults,...JSON.parse(localStorage.getItem(key)||'{}')})}catch{set(defaults)}}
  read();window.addEventListener('storage',read);window.addEventListener('ksnk:home-options',read)
  return()=>{window.removeEventListener('storage',read);window.removeEventListener('ksnk:home-options',read)}
 },[key])
 function change(patch:Partial<typeof defaults>){
  const next={...options,...patch}
  localStorage.setItem(key,JSON.stringify(next));set(next);window.dispatchEvent(new Event('ksnk:home-options'))
 }
 return {options,change}
}
export function TodayOptions(){
 const {options:o,change}=useTodayOptions()
 return <details className="today-options"><summary>Cài đặt hiển thị Tổng quan · Hôm nay</summary>
 <p>Áp dụng riêng cho tài khoản trên trình duyệt này. Ngày được tính theo giờ Việt Nam.</p>
 <div><label>Tổ Giám sát<select value={o.monitor} onChange={e=>change({monitor:e.target.value})}><option value="supervisor">Người giám sát · Số liệu và biểu đồ</option><option value="person">Nhân viên được đánh giá</option><option value="off">Ẩn trên Tổng quan</option></select></label>
 <label>Tổ Dụng cụ<select value={o.cssd} onChange={e=>change({cssd:e.target.value})}><option value="hour">Hôm nay · Theo giờ</option><option value="day">Hôm nay · Khối lượng</option><option value="off">Ẩn trên Tổng quan</option></select></label>
 {([['meetings','Họp hôm nay'],['work','Việc của tôi hôm nay'],['alerts','Giám sát và cảnh báo']] as const).map(([k,title])=><label key={k}><input type="checkbox" checked={o[k]} onChange={e=>change({[k]:e.target.checked})}/>{title}</label>)}</div></details>
}
export function StaffReport({rows,from,to,start=0}:{rows:Record<string,any>[];from:string;to:string;start?:number}){
 const source=useMemo(()=>{
  const report=buildReport(rows.map(x=>[String(x.supervisor||''),String(x.person||x.name||''),Number(x.pass)||0,Number(x.fail)||0]))
  const packet={...report,team:'monitor',from,to,fixed:true,start}
  return reportDocument(html,packet)
 },[rows,from,to,start])
 return <iframe className="staff-report115" title="Tổ Giám sát · Hiệu suất nhân viên" sandbox="allow-scripts" srcDoc={source}/>
}
