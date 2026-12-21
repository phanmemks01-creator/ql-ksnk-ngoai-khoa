import {defaultMenu, type MenuKey,type MenuItem} from './menu'
export const sections=[
 {label:'Điều hành',keys:['home']},
 {label:'Quản lý công việc',keys:['tasks','reminders','plans']},
 {label:'Giám sát chất lượng',keys:['checklists','violations']},
 {label:'Báo cáo và đánh giá',keys:['reports','kpi']},
 {label:'Nhân sự và phối hợp',keys:['staff']},
 {label:'Quản trị hệ thống',keys:['settings']}
] satisfies {label:string;keys:MenuKey[]}[]
export const groupOf=(key:MenuKey)=>sections.findIndex(s=>(s.keys as MenuKey[]).includes(key))
export function grouped(menu:MenuItem[]){
 // Preserve customised ordering inside each category.
 const preset=defaultMenu.filter(x=>menu.some(item=>item.key===x.key))
 const unchanged=menu.every((item,i)=>item.key===preset[i]?.key)
 return sections.flatMap(({keys})=>{
  const items=menu.filter(item=>(keys as MenuKey[]).includes(item.key))
  return unchanged?items.sort((a,b)=>(keys as MenuKey[]).indexOf(a.key)-(keys as MenuKey[]).indexOf(b.key)):items
 })
}
export function destination(value:string|undefined,manager:boolean){
 if(value==='alerts')return value
 const key=defaultMenu.find(item=>item.key===value)?.key
 return !key||key==='home'||(key==='settings'&&!manager)?null:key
}

// Keep the drawer on short landscape phone screens, including widths over 900px.
export const menuOverlay='(max-width:900px), (max-height:500px) and (max-width:1024px)'
