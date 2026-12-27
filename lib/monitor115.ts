import {aggregate,type Mark} from './matrix'
export const metrics={forms:'Số phiếu',pass:'Lượt đạt',errors:'Lượt chưa đạt',total:'Lượt áp dụng',rate:'Tỷ lệ đạt (%)',errorRate:'Tỷ lệ chưa đạt (%)'}
export const groups={form:'Mẫu phiếu',supervisor:'Người giám sát',staff:'Nhân viên được đánh giá',department:'Bộ phận',day:'Ngày'}
export const axes={area:'Khu vực',criterion:'Tiêu chí',group:'Nhóm tiêu chí',staff:'Nhân viên được đánh giá',day:'Ngày'}
export const types={horizontal:'Thanh ngang',bar:'Cột đứng',line:'Đường',table:'Bảng số liệu'}
export type Choice={metric:keyof typeof metrics;axis:string;type:keyof typeof types}
export const initial:Choice={metric:'forms',axis:'form',type:'horizontal'}
export const areaChoice:Choice={metric:'rate',axis:'area',type:'horizontal'}
type Row=Record<string,any>
export type Point={label:string;forms:number;total:number;pass:number;errors:number;items?:Row[]}
export function value(r:Point,c:Choice){
 if(c.metric==='rate'||c.metric==='errorRate')return r.total?Math.round(1000*(c.metric==='rate'?r.pass:r.errors)/r.total)/10:null
 return r[c.metric]
}
export function summarize(rows:Row[],c:Choice){
 const map=new Map<string,Point>()
 for(const r of rows){
  const [id,name]=c.axis==='day'?['',String(r.date||'').slice(0,10)]:c.axis==='staff'?[r.staffId,r.person||r.staffName||r.name]:c.axis==='form'?[r.formCode,r.formName||r.formCode]:['',r[c.axis]]
  const label=String(name||id||'Chưa ghi').trim(),key=String(id||label)
  const p:Point=map.get(key)||{label,forms:0,total:0,pass:0,errors:0,items:[]}
  const pass=Number(r.pass)||0,errors=(Number(r.fail)||0)+(Number(r.poor)||0)
  const total=r.applied==null||r.applied===''?pass+errors:Number(r.applied)||0
  p.forms++;p.pass+=pass;p.total+=total;p.errors+=Math.max(0,total-pass);p.items!.push(r);map.set(key,p)
 }
 return ordered([...map.values()],c)
}
function ordered(rows:Point[],c:Choice){
 return rows.sort((a,b)=>c.axis==='day'?a.label.localeCompare(b.label):(value(b,c)??-1)-(value(a,c)??-1))
}
export function perForm(marks:Mark[],c:Choice){
 if(c.axis!=='area')return ordered(aggregate(marks,c.axis as keyof Omit<typeof axes,'area'>),c)
 const map=new Map<string,Mark[]>()
 for(const m of marks){const name=m.area?.trim()||'Chưa ghi khu vực';if(!map.has(name))map.set(name,[]);map.get(name)!.push(m)}
 return ordered([...map].map(([label,a])=>({...aggregate(a,'form')[0],label})),c)
}
export function chartData(rows:Point[],c:Choice){
 const data=rows.filter(r=>value(r,c)!==null)
 if(!data.length||c.type==='table'||c.type==='horizontal')return undefined
 return {labels:data.map(r=>r.label),values:data.map(r=>value(r,c)!),name:metrics[c.metric],type:c.type}
}

export function monitorBlocks(rows:Row[],c:Choice){
 const list=summarize(rows,c),blocks:import('./team-script').Block[]=[]
 for(let i=0;i<list.length;i+=100){
 const page=list.slice(i,i+100)
 const extra={monitorStyle:c.type}
 blocks.push({...extra,title:'Giám sát · '+metrics[c.metric]+' · '+groups[c.axis as keyof typeof groups],columns:['Nhóm',metrics[c.metric],'Chi tiết'],rows:page.map(r=>[r.label,value(r,c)??'—',r.forms+' phiếu · '+r.pass+'/'+r.total+' đạt · '+r.errors+' chưa đạt']),chart:c.type==='table'?undefined:c.type==='line'?'line':'bar',analysis:metrics[c.metric],action:''})
 }
 return blocks
}
