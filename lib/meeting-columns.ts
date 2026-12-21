// Choose a meaningful repeating column for wide PowerPoint tables.
// Keep every original field, even when the projected table spans several slides.
export function meetingColumns(columns:string[], rows:string[][]) {
 const key=columns.findIndex(c=>['Tiêu đề / nội dung công việc','Nội dung vi phạm','Tên phiếu','Họ tên'].includes(c))
 if(columns.length<=5||key<=0||rows.some(row=>row.length!==columns.length))return {columns,rows}
 const order=[key,...columns.map((_,i)=>i).filter(i=>i!==key)]
 const reorder=(values:string[])=>order.map(i=>values[i])
 return {columns:reorder(columns),rows:rows.map(reorder)}
}
