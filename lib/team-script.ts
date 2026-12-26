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
export const units={cssd:'CSSD · Xử lý dụng cụ',linen:'Đồ vải – Giặt là',vsmt:'Vệ sinh môi trường',monitor:'Giám sát KSNK'}
export type Unit=keyof typeof units
export const keys=Object.keys(units) as Unit[]
export type Package={sheet:string;url:string;code:string;html:string;enabled:boolean}
export function validPackage(v:Package){
 return v&&typeof v.enabled==='boolean'&&[v.sheet,v.url,v.code,v.html].every(s=>typeof s==='string')&&
 (!v.sheet||/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]{20,}(?:[/?#][^\s]*)?$/.test(v.sheet))&&
 (!v.url||/^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+\/s|macros\/s)\/[\w-]{12,}\/exec$/.test(v.url))&&
 v.sheet.length<=1500&&v.url.length<=1500&&v.code.length<=250000&&v.html.length<=250000&&
 (!v.enabled||!!(v.url&&v.code.trim()&&v.html.trim()))
}
// Dated performance tables keep dates first. Existing scripts use the first two columns.
export function chartFields(columns: string[]) {
 return columns[0] === 'Từ ngày' && columns[1] === 'Đến ngày' && columns[2] === 'Kỳ' && columns.length >= 4
   ? { label: 2, value: 3 }
   : { label: 0, value: 1 }
}
export type Block={title:string;columns:string[];rows:(string|number)[][];chart?:'bar'|'line';analysis:string;action:string;reportPeriod?:{from:string;to:string;independent?:boolean}}
export type Packet={label?:string;team:Unit|string;from:string;to:string;blocks:Block[]}
export function validatePacket(data:Packet,team:string,from:string,to:string){
 if(!data||data.team!==team||data.from!==from||data.to!==to||!from||!to||from>to)throw Error('Sai tổ hoặc kỳ báo cáo. Kiểm tra ngày bắt đầu và kết thúc.')
 const str=(v:unknown,max=120)=>typeof v==='string'&&v.trim()&&v.length<=max
 if(!Array.isArray(data.blocks)||!data.blocks.length||data.blocks.length>16)throw Error('Cần từ 1 đến 16 bảng phân tích.')
 for(const b of data.blocks){
  if(!b||!str(b.title)||!str(b.analysis,640)||!str(b.action,640)||!Array.isArray(b.columns)||b.columns.length<2||b.columns.length>7||!b.columns.every(c=>str(c,60))||
    !Array.isArray(b.rows)||!b.rows.length||b.rows.length>100||!b.rows.every(r=>Array.isArray(r)&&r.length===b.columns.length&&r.every(v=>typeof v==='string'?v.length<=160:Number.isFinite(v)))||
    (b.chart&&(!['bar','line'].includes(b.chart)||!b.rows.every(r=>typeof r[chartFields(b.columns).value]==='number'))))throw Error('Kiểm tra tiêu đề, bảng (2–7 cột, 1–100 dòng), kết luận và hướng khắc phục. Cột giá trị của biểu đồ phải là số.')
 }
 return data
}
export function sample(key:string,sheet:string):Package{
 if(!/^[a-zA-Z0-9:_-]+$/.test(key))throw Error('Mã bộ phận không hợp lệ.')
 const title=keys.includes(key as Unit)?units[key as Unit]:'Báo cáo '+key
 const id=sheet.match(/\/d\/([\w-]+)/)?.[1]||'DIEN_ID_BANG_TINH'
 return {sheet,url:'',enabled:false,code:`// Triển khai Web App chạy bằng quyền người truy cập, giới hạn trong đơn vị.
// Mỗi tổ thay hàm phanTich theo nghiệp vụ riêng. Không ghi mật khẩu hoặc khóa vào đây.
const ID_BANG = '${id}'
function phanTich(from,to) {
  const ss = SpreadsheetApp.openById(ID_BANG)
  // Đọc tab cần thiết, lọc theo from, to rồi tạo một hoặc nhiều bảng tổng hợp.
  // Mỗi bảng gồm title, columns, rows, analysis, action. Tùy chọn chart là bar hoặc line.
  // Ví dụ định dạng, thay bằng kết quả thật:
  // const ngay = iso => iso.split('-').reverse().join('/')
  // return [{title:'Khối lượng', columns:['Từ ngày','Đến ngày','Kỳ','Số lượng'], rows:[[ngay(from),ngay(to),'Kỳ này',soLuong]], chart:'bar', analysis:'Nhận xét', action:'Biện pháp'}]
  return []
}
function doGet(e) {
  const from = e.parameter.from, to = e.parameter.to
  const report = {team:'${key}',from,to,blocks:phanTich(from,to)}
  if(e.parameter.format === "json") return ContentService.createTextOutput(JSON.stringify(report)).setMimeType(ContentService.MimeType.JSON)
  const page = HtmlService.createTemplateFromFile('Index')
  page.json = JSON.stringify(report)
  return page.evaluate().setTitle('${title}')
}`,html:`<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><base target="_top">
<style>body{font:16px Arial;color:#123966;margin:4%}table{border-collapse:collapse}td{padding:10px;border-bottom:1px solid #ccdcef}textarea{width:100%}</style>
</head><body>
<h2>${title}</h2>
<p>Sao chép kết quả về Báo cáo mới để ghép vào PowerPoint.</p>
<textarea id="result" rows="5" readonly onclick="this.select()"><?= json ?></textarea>
<div id="view"></div>
<script>
const data = JSON.parse(document.getElementById('result').value)
const root = document.getElementById('view')
function add(tag,text){const el=document.createElement(tag);el.textContent=text;root.appendChild(el);return el}
if(!data.blocks.length) add('p','Chưa có dữ liệu. Cần tùy chỉnh hàm phanTich.')
data.blocks.forEach(b=>{
 add('h3',b.title)
 const table=add('table','')
 ;[b.columns,...b.rows].forEach(row=>{const tr=table.insertRow();row.forEach(v=>tr.insertCell().textContent=v)})
 add('p',b.analysis)
 add('p',b.action)
})
</script></body></html>`}
}
export function teamFor(dept:string):Unit|undefined{
 const name=(dept||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/^.*ksnk\s*-\s*/,'').trim().replace(/^to /,'')
 if(['dung cu','xu ly dung cu','cssd','khu khuan – tiet khuan'].includes(name))return 'cssd'
 if(['do vai','do vai – giat la'].includes(name))return 'linen'
 if(['ve sinh moi truong','vsmt'].includes(name))return 'vsmt'
 if(['giam sat','giam sat ksnk'].includes(name))return 'monitor'
}
export function validReportDates(from: unknown, to: unknown) {
  return (
    typeof from === 'string' &&
    typeof to === 'string' &&
    from <= to &&
    [from, to].every(
      (day) =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().slice(0, 10) === day,
    )
  )
}
