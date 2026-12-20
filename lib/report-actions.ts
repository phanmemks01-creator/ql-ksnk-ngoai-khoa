type Row=Record<string,any>
export const topics={
 overview:'Tổng quan hoạt động',tasks:'Công việc trọng điểm và đột xuất',incidents:'Nhật ký sự cố',issues:'Tồn tại và kiến nghị',weekly:'Kế hoạch tuần',monthly:'Kế hoạch tháng',checklists:'Kết quả giám sát',routine:'Lỗi thường quy',sudden:'Lỗi đột xuất và vi phạm',matrix:'Ma trận phiếu giám sát',kpi:'KPI nhân viên','next-week':'Kế hoạch tuần sau',opinions:'Ý kiến và kiến nghị'
}
export type Topic=keyof typeof topics
export type Finding={id:Topic;title:string;result:string;analysis:string;action:string;owner:string;when:string;proof:string;state:'Rà soát'|'Theo dõi'|'Chưa đánh giá'}
const rows=(x:unknown):Row[]=>Array.isArray(x)?x.filter(v=>v&&typeof v==='object'):[]
const n=(x:unknown)=>Number.isFinite(Number(x))?Number(x):0
const sum=(a:Row[],key:string)=>a.reduce((v,r)=>v+n(r[key]),0)
const empty=(v:unknown)=>!String(v??'').trim()
const pct=(v:number,total:number)=>total?(100*v/total).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'chưa tính được'
const brief=(x:unknown)=>String(x||'Chưa phân loại').replace(/\s+/g,' ').slice(0,90)
const closed=(r:Row)=>/^(đã )?(hoàn thành|hoàn tất|xong|đóng|khắc phục)( sau hạn| đúng hạn)?$/i.test(String(r.status||'').trim())
const top=(a:Row[],key:string)=>a.reduce<Row|undefined>((best,r)=>!best||n(r[key])>n(best[key])?r:best,undefined)
export function finding(id:Topic,d:Row):Finding{
 const title=topics[id],s=d.summary||{}
 function make(attention:boolean,result:string,analysis:string,action:string,owner:string,when:string,proof:string):Finding{
  return {id,title,result,analysis,action,owner,when,proof,state:attention?'Rà soát':'Theo dõi'}
 }
 const none=(why='Chưa có bản ghi trong kỳ và phạm vi đang chọn.',action='Kiểm tra bộ lọc và đối chiếu sổ nguồn. Bổ sung bản ghi còn thiếu hoặc xác nhận không phát sinh.'):Finding=>({
  id,title,state:'Chưa đánh giá',result:why,analysis:'Chưa đủ căn cứ để kết luận về kết quả thực hiện.',action,owner:'Đầu mối báo cáo của tổ',when:'Trước khi chốt báo cáo',proof:'Số liệu đã đối chiếu hoặc xác nhận của tổ'
 })
 switch(id){
 case 'overview':
 case 'tasks':{
  const all=id==='overview',a=rows(d.tasks)
  const total=all?n(s.taskTotal):a.length,done=all?n(s.taskDone):a.filter(r=>r.reportDone).length,late=all?n(s.overdue):a.filter(r=>r.reportOverdue).length
  const forms=n(s.checklistForms),violations=n(s.violationCount)
  if(!total&&(!all||!(forms+violations+n(s.issueCount)+n(s.weeklyTotal)+n(s.monthlyTotal))))return none()
  const peak=all?top(rows(d.rows),'overdueTasks'):undefined
  const missing=a.filter(r=>!r.reportDone&&empty(r.endDate)).length
  return make(!!(late||missing||all&&violations),total?'Hoàn thành '+done+'/'+total+' công việc ('+pct(done,total)+'). Còn '+(total-done)+' việc chưa hoàn thành.':'Chưa ghi nhận giao việc.',
   (all?forms+' phiếu giám sát, '+violations+' vi phạm. ':'')+late+' việc quá hạn.'+(late&&peak&&peak.overdueTasks?' '+brief(peak.department)+' có '+peak.overdueTasks+' việc quá hạn.':!all?' '+missing+' việc còn mở chưa đặt hạn.':''),
   late?'Rà từng việc quá hạn, ghi nguyên nhân đã xác minh, thống nhất người xử lý và ngày hoàn tất.':missing?'Bổ sung hạn cho việc còn mở và xác nhận với người thực hiện.':all&&violations?'Kiểm tra tiến độ xử lý vi phạm và đối chiếu minh chứng.':total>done?'Xác nhận các mốc còn lại và nhắc việc trước hạn.':'Đối chiếu kết quả với minh chứng và chốt số liệu.',
   all?'Lãnh đạo khoa và tổ trưởng':'Tổ trưởng phụ trách','Tại giao ban gần nhất','Danh sách việc đã chốt hạn và kết quả kiểm tra')
 }
 case 'incidents':
 case 'issues':{
  const incident=id==='incidents',a=rows(incident?d.incidentIssues:d.otherIssues)
  if(!a.length)return none()
  const open=a.filter(r=>!closed(r)),missing=open.filter(r=>empty(r.owner)||empty(r.deadline)).length,unplanned=open.filter(r=>empty(r.action)).length
  return make(!!open.length,a.length+(incident?' sự cố':' tồn tại')+', '+open.length+' nội dung chưa ghi nhận hoàn tất.',missing+' nội dung còn thiếu đầu mối hoặc hạn xử lý. '+unplanned+' nội dung còn thiếu phương án.',
   !open.length?'Đối chiếu biên bản hoàn tất và kiểm tra khả năng tái diễn.':incident?'Xác minh diễn biến, đánh giá mức độ ảnh hưởng theo quy trình bệnh viện và ghi biện pháp ngăn tái diễn.':'Phân loại vướng mắc theo thẩm quyền, chốt phương án tại tổ và trình nội dung vượt thẩm quyền.',
   incident?'Lãnh đạo khoa và tổ liên quan':'Tổ trưởng phụ trách',incident&&open.length?'Rà soát ngay theo quy trình':'Tại giao ban gần nhất',incident?'Biên bản xử lý và kết quả kiểm tra lại':'Phiếu theo dõi có kết quả và người xác nhận')
 }
 case 'weekly':
 case 'monthly':{
  const a=rows(d[id]),week=id==='weekly'
  if(!a.length)return none()
  const done=n(week?s.weeklyDone:s.monthlyDone),late=a.filter(r=>/quá hạn/i.test(r.status)).length
  return make(done<a.length,'Hoàn thành '+done+'/'+a.length+' nội dung ('+pct(done,a.length)+').', (a.length-done)+' nội dung chưa hoàn thành, trong đó '+late+' nội dung có trạng thái quá hạn.',
  done===a.length?'Đối chiếu sản phẩm bàn giao và xác nhận kết quả của kỳ.':week?'Chốt đầu việc chuyển tiếp, lý do và hạn mới. Tránh tạo lại việc đã có.':'Chia phần chưa hoàn thành thành các mốc tuần, xác nhận nguồn lực và báo cáo vướng mắc.',
  'Tổ trưởng lập kế hoạch',week?'Trước khi duyệt tuần tới':'Khi rà soát kế hoạch tháng','Kế hoạch cập nhật kèm sản phẩm bàn giao')
 }
 case 'checklists':
 case 'matrix':{
  const matrix=id==='matrix',a=rows(matrix?d.formMatrices:d.checks)
  if(!a.length)return matrix?none('Chưa có ma trận được chọn.','Chọn mẫu phiếu có dữ liệu trong kỳ rồi kiểm tra lại.'):none()
  const total=sum(a,matrix?'evaluated':'applied'),pass=sum(a,'pass'),fail=sum(a,'fail')
  if(!total)return none('Không có lượt tiêu chí áp dụng.','Đối chiếu tiêu chí không áp dụng và kiểm tra dữ liệu chấm phiếu.')
  if(total!==pass+fail)return none('Số lượt đạt và không đạt chưa khớp tổng áp dụng.','Đối chiếu từng phiếu trước khi công bố tỷ lệ.')
  const peak=top(a,'fail')
  return make(fail>0,(matrix?a.length+' mẫu đã chọn, '+sum(a,'formCount'):a.length)+' phiếu. Đạt '+pass+'/'+total+' lượt áp dụng ('+pct(pass,total)+').',
   fail+' lượt không đạt hoặc kém. '+(fail&&peak?'Nhiều nhất ở '+(matrix?'mẫu ':'phiếu ')+brief(peak.formName||peak.formCode)+' ('+peak.fail+' lượt).':'Tỷ lệ tính trên tổng lượt áp dụng, loại trừ lượt không áp dụng.'),
   fail?'Đối chiếu từng tiêu chí chưa đạt với minh chứng, hướng dẫn lại và chấm lại cùng tiêu chí.':'Duy trì kiểm tra chéo và đối chiếu mức bao phủ của các mẫu phiếu.',
   'Tổ giám sát và bộ phận liên quan','Đợt giám sát kế tiếp','Phiếu tái kiểm và tỷ lệ đạt trên cùng tiêu chí')
 }
 case 'routine':
 case 'sudden':{
  const routine=id==='routine',a=rows(routine?d.errorStats:d.suddenErrorStats),count=routine?sum(a,'count'):rows(d.violations).length
  if(!count&&!(routine?rows(d.checks).length:rows(d.violations).length))return none()
  const peak=top(a,'count'),warnings=a.filter(r=>r.alert).length
  return make(!!count,count+(routine?' lượt lỗi thường quy.':' vi phạm, tổng điểm trừ '+n(s.violationPoints)+'.'),
   peak?'Nhóm có số lượt cao nhất là '+brief(peak.errorName)+' ('+peak.count+'/'+count+'). '+warnings+' nhóm được gắn cảnh báo.':'Chưa ghi nhận nhóm lỗi trong dữ liệu chi tiết.',
   !count?'Đối chiếu mức bao phủ và duy trì giám sát.':routine?'Rà soát thao tác tại nhóm lỗi phổ biến, hướng dẫn tại chỗ và so sánh số lỗi trên cùng số lượt áp dụng.':'Xác minh từng biên bản, thống nhất biện pháp phòng ngừa và kiểm tra tái diễn.',
   'Tổ giám sát và tổ trưởng','Trước kỳ báo cáo tiếp theo',routine?'Bảng kiểm tái giám sát':'Biên bản xác minh và kết quả khắc phục')
 }
 case 'kpi':{
  const a=rows(d.kpiReport?.rows)
  if(!a.length)return none()
  const ranks=new Map<string,number>()
  for(const r of a){const rank=String(r.ranking||r.rank||'Chưa xếp loại');ranks.set(rank,(ranks.get(rank)||0)+1)}
  const missing=a.filter(r=>!n(r.taskCount)&&!n(r.checkCount)&&!n(r.violationCount)).length
  return make(!!missing,a.length+' nhân viên. Điểm bình quân '+(d.kpiReport.summary?.averageScore??'chưa xác định')+'.',
   Array.from(ranks,([k,v])=>k+' · '+v).join('   |   ')+'. '+missing+' hồ sơ không có lượt giao việc, giám sát hoặc vi phạm.',
   'Đối chiếu từng thành phần điểm với dữ liệu nguồn và tiếp nhận phản hồi trước khi xác nhận xếp loại.',
   'Lãnh đạo khoa và tổ trưởng','Trước khi chốt KPI','Bảng điểm đối soát và phản hồi đã xử lý')
 }
 case 'next-week':{
  const a=rows(d.nextWeekPlan)
  if(!a.length)return none('Chưa có đầu việc cho tuần sau.','Đối chiếu việc chuyển tiếp và kế hoạch đã duyệt trước khi giao việc.')
  const missing=a.filter(r=>empty(r.owner)||empty(r.toDate)).length
  return make(!!missing,a.length+' nội dung dự kiến cho tuần tới.',a.filter(r=>r.kind==='TASK').length+' công việc, '+a.filter(r=>r.kind==='ISSUE').length+' tồn tại, '+a.filter(r=>r.kind==='PLAN').length+' kế hoạch. '+missing+' nội dung thiếu phụ trách hoặc hạn.',
  missing?'Bổ sung người phụ trách và hạn xử lý trước khi phân công.':'Đối chiếu lịch làm việc, xác nhận nguồn lực và thống nhất kết quả cần bàn giao.',
  'Tổ trưởng và người được giao','Trước khi bắt đầu tuần','Danh sách có người nhận, hạn và kết quả dự kiến')
 }
 case 'opinions':return rows(d.opinions).length?make(false,rows(d.opinions).length+' ý kiến trong kỳ.','Cần phân biệt ý kiến đề xuất với quyết định đã duyệt.','Ghi quyết định, người thực hiện và mốc phản hồi cho từng ý kiến.','Thư ký giao ban','Khi kết thúc giao ban','Biên bản đã xác nhận'):none()
 }
}
