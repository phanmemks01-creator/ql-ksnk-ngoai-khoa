import type {SourceConfig,SourceMetric} from './source-metrics'
export const teams={cssd:'CSSD · Xử lý dụng cụ',vsmt:'Vệ sinh môi trường',linen:'Đồ vải – Giặt là',monitor:'Giám sát KSNK'}
type Team=keyof typeof teams
const columns:Record<Team,string[]>={
 cssd:['Bộ dụng cụ xử lý','bộ','Bộ giao đúng hạn','Bộ đến hạn','Mẻ đạt','Mẻ kiểm tra'],
 linen:['Khối lượng giặt','kg','Lượt cấp đúng hạn','Lượt yêu cầu','Mẫu đạt','Mẫu kiểm tra'],
 vsmt:['Lượt vệ sinh','lượt','Lượt đúng hạn','Lượt đến hạn','Vị trí đạt','Vị trí kiểm tra'],
 monitor:['Phiếu giám sát','phiếu','Lượt thực hiện','Lượt kế hoạch','Tiêu chí đạt','Tiêu chí áp dụng']
}
export function preset(team:string):SourceConfig{
 const k=team as Team,[qty,unit,num,den,pass,all]=columns[k]
 const ratio=(label:string,column:string,denominator:string):SourceMetric=>({label,column,denominator,method:'ratio',unit:'%',direction:'min'})
 return {name:teams[k],sheet:'KSNK_'+team.toUpperCase(),spreadsheet:'',dateColumn:'Ngày',metrics:[
 {label:qty,unit,column:qty,method:'sum'},ratio(k==='monitor'?'Thực hiện kế hoạch':'Đúng hạn',num,den),ratio('Giám sát · '+pass,pass,all)]}
}
// Bound Apps Script runs only in the selected spreadsheet. It never sends data.
export function script(team:string){
 const cfg=preset(team)
 return `function caiDatKSNK_${team}() {
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  const cfg = ${JSON.stringify(cfg,null,2)}
  const headers = [cfg.dateColumn].concat(cfg.metrics.flatMap(m => [m.column,m.denominator].filter(Boolean)))
  let tab = ss.getSheetByName(cfg.sheet)
  if (!tab) {
    tab = ss.insertSheet(cfg.sheet)
    tab.getRange(1,1,1,headers.length).setValues([headers]).setBackground('#123e6e').setFontColor('white')
    tab.setFrozenRows(1)
    tab.getRange('A2:A').setNumberFormat('yyyy-mm-dd')
    tab.getRange('B2:F').setNumberFormat('0.##')
    tab.autoResizeColumns(1,headers.length)
  }
  cfg.spreadsheet = ss.getId()
  SpreadsheetApp.getUi().alert('Sao chép cấu hình về Cài đặt của KSNK',JSON.stringify({team:'${team}',config:cfg}),SpreadsheetApp.getUi().ButtonSet.OK)
}`
}
export function previousPeriod(from:string,to:string){
 const a=new Date(from),b=new Date(to)
 if(!(a<=b))throw Error('Chọn khoảng ngày hợp lệ.')
 const iso=(d:Date)=>d.toISOString().slice(0,10)
 const end=new Date(+a-86400000)
 const months=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth()+1
 const full=a.getUTCDate()===1&&new Date(+b+86400000).getUTCDate()===1
 const start=full?new Date(Date.UTC(a.getUTCFullYear(),a.getUTCMonth()-months,1)):new Date(+end-(+b-+a))
 return {from:iso(start),to:iso(end)}
}
export type Measure={label:string;unit:string;value:number|null;target?:number;direction?:'max'|'min';previous?:number|null;basis?:string}
export type Board={team:string;metrics:Measure[];period:string;prior:string}
export function assess(m:Measure){
 const {value:v,target:t,previous:p}=m
 const delta=v!=null&&p!=null?v-p:null
 const miss=v!=null&&t!=null&&(m.direction==='max'?v>t:v<t)
 const status=v==null?'Chưa đủ dữ liệu':t==null?'Chưa đặt mục tiêu':miss?'Cần rà soát':'Đạt'
 return {delta,miss,status}
}
export const fmt=(n?:number|null)=>n==null?'—':n.toLocaleString('vi-VN',{maximumFractionDigits:2})
export function conclusion(ms:Measure[]){
 const gaps=ms.filter(m=>assess(m).miss),unknown=ms.filter(m=>m.value==null).length
 const rated=ms.filter(m=>m.value!=null&&m.target!=null).length
 return (rated?(rated-gaps.length)+'/'+rated+' chỉ số đã đánh giá đạt mục tiêu. ':'Chưa đủ căn cứ xếp mức đạt. ')+(unknown?unknown+' chỉ số thiếu dữ liệu. ':'')+
 (gaps.length?'Tổ trưởng kiểm tra '+gaps.slice(0,2).map(m=>m.label).join(', ')+', xác minh nguyên nhân và chốt hạn khắc phục tại giao ban.':unknown?'Đối chiếu số liệu nguồn và mẫu số trước khi chốt.':rated?'Duy trì theo dõi và kiểm tra lại kỳ sau.':'Đối chiếu với chỉ tiêu đã duyệt trước khi kết luận.')
}
export function cells(m:Measure){
 const {delta,status}=assess(m)
 return [m.label,m.unit,m.value??'—',m.previous??'—',delta==null?'—':Math.round(delta*100)/100,m.target==null?'—':(m.direction==='max'?'≤ ':'≥ ')+fmt(m.target),status]
}
export const labels=['Chỉ số','ĐVT','Kỳ này','Kỳ trước','Chênh lệch','Mục tiêu','Đánh giá']
