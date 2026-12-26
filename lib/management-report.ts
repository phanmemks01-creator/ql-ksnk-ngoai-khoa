import {pareto,scoreTable,type Row,type Model,format} from './operations'
import {checklistBriefs} from './checklist-brief'
import {finding} from './report-actions'
import {units,type Packet} from './team-script'
export type Chapter={title:string;headers:string[];rows:string[][];note:string;action:string;chart?:'bar'|'line'}
export type Report={scope:string;period:string;comparison:string;chapters:Chapter[]}
export function chapters(d:Row,now:Model,past:Model|undefined,packets:Packet[],remarks:string){
 const all:Chapter[]=[]
 const table=(title:string,headers:string[],rows:unknown[][],note='',action='',chart?:'bar'|'line')=>all.push({title,chart,headers,rows:rows.map(row=>row.map(v=>v==null||v===''?'—':String(v))),note,action})
 const base=(title:string,data:Row[],names:string[],fields:string[],id:Parameters<typeof finding>[0])=>{
  const f=finding(id,d)
  table(title,names,data.map(r=>fields.map(k=>r[k])),f.result+' '+f.analysis,f.action)
 }
 table('01 · Tóm tắt điều hành',['Chỉ số','Kỳ này','Đối chiếu','Thay đổi'],scoreTable(now,past).map(r=>r.cells),now.text,now.action)
 table('02 · Chuyển tiếp trước kỳ',['Loại','Nội dung','Phụ trách','Hạn','Trạng thái'],[...(d.carryTasks||[]).map((r:Row)=>['Việc',r.title,r.assignee,r.endDate,r.status]),...(d.carryIssues||[]).map((r:Row)=>['Tồn tại',r.issue,r.owner,r.deadline,r.status])],'Các bản ghi trước kỳ còn mở tại thời điểm tải. Không cộng vào số phát sinh.')
 table('03 · Phân bổ theo bộ phận',['Bộ phận','Giao','Hoàn thành','Quá hạn','Phiếu','Vi phạm'],(d.rows||[]).map((r:Row)=>[r.department,r.taskCount,r.completedTasks,r.overdueTasks,r.checklistCount,r.violationCount]))
 base('04 · Kế hoạch tuần',d.weekly||[],['Kế hoạch','Loại','Phụ trách','Hạn','Trạng thái'],['content','type','owner','toDate','status'],'weekly')
 base('04 · Kế hoạch tháng',d.monthly||[],['Kế hoạch','Loại','Phụ trách','Hạn','Trạng thái'],['content','type','owner','toDate','status'],'monthly')
 base('05 · Công việc',d.tasks||[],['Nội dung','Thực hiện','Hạn','Trạng thái','Phê duyệt'],['title','assignee','endDate','status','approvalStatus'],'tasks')
 if(!packets.length)table('06 · Hiệu suất từng tổ',['Nguồn','Tình trạng'],[],'Chưa ghép dữ liệu chuyên môn từ mẫu của bộ phận.')
 for(const p of packets)for(const b of p.blocks)table('06 · '+(p.label||units[p.team as keyof typeof units]||p.team)+' · '+b.title,b.columns,b.rows,b.analysis,b.action,b.chart)
 const briefs=checklistBriefs(d)
 if(!briefs.length)table('07 · Giám sát',['Bảng kiểm','Số phiếu'],[])
 for(const b of briefs)table('07 · '+b.title,['Phiếu','Đạt','Áp dụng','Chưa đạt','Tỷ lệ'],[[b.forms,b.pass,b.total,b.errors,b.rate]],b.conclusion,[b.recommendation,b.opinion].filter(Boolean).join(' '))
 const prev=new Set(pareto(d.priorMatrices||[]).map(r=>r.key))
 table('08 · Pareto các lượt chưa đạt',['Mẫu','Tiêu chí','Lỗi','Tỷ trọng','Tích lũy','Cũng gặp kỳ đối chiếu'],pareto(d.formMatrices||[]).map(r=>[r.code,r.label,r.count,format(r.share,'%'),format(r.cumulative,'%'),prev.has(r.key)?'Có':'—']),'Xếp theo tần suất. Cần đánh giá riêng mức độ ảnh hưởng.')
 base('08 · Vi phạm',d.violations||[],['Ngày','Bộ phận','Nội dung','Mức độ'],['date','department','errorName','level'],'sudden')
 base('08 · Nhật ký sự cố',d.incidentIssues||[],['Ghi nhận','Sự cố','Phụ trách','Trạng thái'],['date','issue','owner','status'],'incidents')
 base('09 · Nhân sự và KPI',d.kpiReport?.rows||[],['Mã','Nhân viên','Bộ phận','Điểm'],['staffId','name','department','total'],'kpi')
 base('10 · Tồn tại và nguyên nhân',d.otherIssues||[],['Tồn tại','Nguyên nhân đã ghi','Phương án','Hạn','Phụ trách'],['issue','cause','action','deadline','owner'],'issues')
 base('11 · '+(d.upcoming ? d.upcoming.label+' ('+d.upcoming.from+' – '+d.upcoming.to+')':'Kế hoạch kỳ tới'),d.nextWeekPlan||[],['Nội dung','Bộ phận','Phụ trách','Hạn'],['content','department','owner','toDate'],'next-week')
 table('12 · Kết luận và kiến nghị',['Nội dung','Phụ trách','Kiến nghị'],(d.issues||[]).filter((r:Row)=>r.recommendation).map((r:Row)=>[r.issue,r.owner,r.recommendation]),remarks||now.text,now.action)
 return all
}
