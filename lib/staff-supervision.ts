export function buildReport(data:[string,string,number,number][]){
 function group(index:number){
  const map=new Map<string,[string,number,number,number]>()
  for(const r of data){
   const label=String(r[index]||'').trim()||'Chưa ghi tên'
   const row:[string,number,number,number]=map.get(label)||[label,0,0,0]
   row[1]++;row[2]+=r[2];row[3]+=r[3];map.set(label,row)
  }
  return Array.from(map.values()).sort((a,b)=>b[1]-a[1]).map(r=>r.concat(r[2]+r[3]?Math.round(1000*r[2]/(r[2]+r[3]))/10+'%':'—'))
 }
 const groups=[group(0),group(1)]
 const blocks=groups.flatMap((rows,i)=>{const list:import('./team-script').Block[]=[]
  for(let j=0;j<rows.length;j+=100)list.push({title:(i?'Nhân viên được đánh giá':'Người giám sát')+(j?' · tiếp theo':''),columns:['Họ tên','Số phiếu','Đạt','Không đạt','Tỷ lệ đạt'],rows:rows.slice(j,j+100),chart:'bar' as const,analysis:'Số phiếu trong kỳ: '+data.length,action:'Rà soát tiêu chí chưa đạt.'})
  return list
 })
 return {data:{groups},blocks}
}