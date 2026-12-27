// Mẫu cho Cài đặt → Đường link báo cáo. Chọn tab chứa một dòng cho mỗi phiếu.
// Chỉ dùng bảng tính được phép chia sẻ với người xem báo cáo của tổ.
function kyBaoCao(today){return {from:today,to:today}}
function phanTich(from,to){
 const rows=SpreadsheetApp.getActiveSpreadsheet().getActiveSheet().getDataRange().getDisplayValues()
 const names=rows.shift().map(s=>s.trim().toLowerCase())
 function col(...opts){const k=names.findIndex(v=>opts.includes(v));if(k<0)throw Error('Thiếu cột '+opts[0]);return k}
 const date=col('ngày giám sát','ngày'),inspector=col('người giám sát'),person=col('họ tên','họ và tên','nhân viên'),pass=col('đạt'),fail=col('không đạt','chưa đạt')
 function number(v){if(!/^\d+$/.test(String(v).trim()))throw Error('Kiểm tra số tiêu chí đạt và không đạt');return Number(v)}
 const data=[]
 for(const r of rows){
  if(!r[date])continue
  const s=r[date].trim().split(/[ T]/)[0],m=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  const day=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):s
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('Ngày không hợp lệ: '+s)
  if(day<from||day>to)continue
  data.push([r[inspector],r[person],number(r[pass]),number(r[fail])])
 }
 return buildReport(data)
}
function buildReport(data){
 function group(index){
  const map=new Map()
  for(const r of data){
   const label=String(r[index]||'').trim()||'Chưa ghi tên'
   const row=map.get(label)||[label,0,0,0]
   row[1]++;row[2]+=r[2];row[3]+=r[3];map.set(label,row)
  }
  return Array.from(map.values()).sort((a,b)=>b[1]-a[1]).map(r=>r.concat(r[2]+r[3]?Math.round(1000*r[2]/(r[2]+r[3]))/10+'%':'—'))
 }
 const groups=[group(0),group(1)]
 const blocks=groups.flatMap((rows,i)=>{const list=[]
  for(let j=0;j<rows.length;j+=100)list.push({title:(i?'Nhân viên được đánh giá':'Người giám sát')+(j?' · tiếp theo':''),columns:['Họ tên','Số phiếu','Đạt','Không đạt','Tỷ lệ đạt'],rows:rows.slice(j,j+100),chart:'bar',analysis:'Số phiếu trong kỳ: '+data.length,action:'Rà soát tiêu chí chưa đạt.'})
  return list
 })
 return blocks.length?{data:{groups},blocks}:{data:{groups}}
}