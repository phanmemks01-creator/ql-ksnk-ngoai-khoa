import {briefSlides,checklistBriefs} from '../../../../lib/checklist-brief'
import {measured} from '../../../../lib/cpu-budget'
import {finding,type Topic} from '../../../../lib/report-actions'
import {actionSlides,design,coverSlide,sectionSlide,summarySlide,tablePages,palette,themes} from '../../../../lib/slide-design'
import {actor,db} from '../../../../lib/auth'
import {featureScope,inFeatureScope,managedDepartments} from '../../../../lib/feature-permissions'
import {GET as reports} from '../../modules/route'
import {aggregate,colors,defaults,levels,severity} from '../../../../lib/matrix'
import {sectionTitles,type Section,type SectionKey} from '../../../../lib/briefing-sections'
import {briefingGraphs} from '../../../../lib/briefing-charts'
import {addProgressChart,briefingMetrics,departmentProgress} from '../../../../lib/briefing-progress'
export const runtime='nodejs'
type Row=Record<string,any>
function sections(data:Row,keys:SectionKey[],scale:typeof defaults){
 const result:Section[]=[]
 const plain=(key:SectionKey,cols:string[],fields:string[],rows:Row[])=>result.push({title:sectionTitles[key],columns:cols,rows:rows.map(r=>fields.map(f=>r[f]??''))})
 for(const key of keys){
  switch(key){
   case 'overview':plain(key,['Bộ phận','Giao việc','Hoàn thành','Quá hạn','Phiếu giám sát','Vi phạm'],['department','taskCount','completedTasks','overdueTasks','checklistCount','violationCount'],data.rows);break
   case 'tasks':plain(key,['Công việc','Thực hiện','Hạn','Trạng thái','Phê duyệt'],['title','assignee','endDate','status','approvalStatus'],data.tasks);break
   case 'issues':plain(key,['Tồn tại','Phương án','Phụ trách','Hạn'],['issue','action','owner','deadline'],data.issues);break
   case 'next':plain(key,['Nội dung','Phụ trách','Từ ngày','Đến ngày','Trạng thái'],['content','owner','fromDate','toDate','status'],data.nextWeekPlan);break
   case 'opinions':plain(key,['Bộ phận','Mẫu phiếu','Ý kiến'],['department','formName','opinion'],data.opinions);break
   case 'errors':plain(key,['Loại','Lỗi','Số lần','Cảnh báo'],['type','errorName','count','alertLabel'],[...data.errorStats.map((r:Row)=>({...r,type:'Thường quy'})),...data.suddenErrorStats.map((r:Row)=>({...r,type:'Vi phạm'}))]);break
   case 'staff':case 'content':{
    const rows=data.formMatrices.flatMap((m:Row)=>aggregate(m.marks,key==='staff'?'staff':'criterion').sort((a,b)=>(b.errorRate??-1)-(a.errorRate??-1)).map(r=>{const level=severity(r,'rate',scale);return [m.formCode,r.label,r.total,r.pass,r.fail,r.poor,r.passRate,r.errorRate,level<0?(r.total?'Chưa đủ lượt':'Chưa có dữ liệu'):(scale.labels||levels)[level]]}))
    result.push({title:sectionTitles[key],columns:['Mẫu phiếu',key==='staff'?'Nhân viên':'Tiêu chí','Lượt hợp lệ','Đạt','Không đạt','Kém','Đạt (%)','Không đạt (%)','Cảnh báo'],rows});break
   }
  }
 }
 return result
}
function addBriefingChartSlides(deck:any,section:Section,scope:string,period:string,next:()=>number){
 const graphs=briefingGraphs(section.rows,10)
 for(const graph of graphs){
  const slide=sectionSlide(deck,section.title+' · '+graph.formCode,scope,period,next())
  slide.addText('Tỷ lệ đạt và không đạt của tối đa 10 mục có tỷ lệ lỗi cao nhất',{x:.68,y:2.15,w:11.7,h:.28,fontSize:12,color:'506880'})
  slide.addChart(deck.ChartType.bar,[
   {name:'Đạt',labels:graph.labels,values:graph.pass},
   {name:'Không đạt và Kém',labels:graph.labels,values:graph.fail}
  ],{x:.68,y:2.62,w:11.95,h:4.26,
    barDir:'bar',barGrouping:'stacked',showLegend:true,showTitle:false,
    chartColors:['0C9785','D44A4B'],catAxisLabelFontSize:11,valAxisLabelFontSize:10,
    valAxisMinVal:0,valAxisMaxVal:100,showValue:false})
 }
}
export async function POST(req:Request){return measured(()=>handlePost(req))}
async function handlePost(req:Request){
 const user=await actor()
 if(!user||req.headers.get('origin')!==new URL(req.url).origin)return Response.json({error:'Thiếu quyền xuất báo cáo tổng hợp'},{status:403})
 const exportScope=await featureScope(user,'reports','export')
 if(exportScope==='none')return Response.json({error:'Chưa được cấp quyền xuất Excel/PowerPoint.'},{status:403})
 const {format,keys,departments,filters,layout='detailed',theme='lagoon'}=await req.json()
 if(!Array.isArray(departments)||!filters||typeof filters!=='object'||Array.isArray(filters))return Response.json({error:'Bộ lọc báo cáo không hợp lệ'},{status:400})
 if(typeof theme!=='string'||!Object.hasOwn(themes,theme)||!['summary','detailed'].includes(layout)||!['pptx','xlsx'].includes(format)||!Array.isArray(keys)||!keys.length||keys.length>8||new Set(keys).size!==keys.length||!keys.every(k=>Object.hasOwn(sectionTitles,k))||!Array.isArray(departments)||departments.length>24||!departments.every(d=>typeof d==='string'&&d.trim().length>0&&d.length<=160))return Response.json({error:'Lựa chọn xuất không hợp lệ'},{status:400})
 if(exportScope!=='hospital'){
  const department=user.team_department||user.department
  if(!department||!inFeatureScope(user,exportScope,department,user.staff_code,user.name))
   return Response.json({error:'Không có phạm vi xuất báo cáo hợp lệ.'},{status:403})
  const permitted=exportScope==='team'?managedDepartments(user):[department];
  if(departments.some((d:string)=>!permitted.some(p=>p.toLocaleLowerCase('vi')===d.toLocaleLowerCase('vi'))))
   return Response.json({error:'Bộ phận ngoài phạm vi.'},{status:403})
  if(!departments.length)departments.splice(0,departments.length,...permitted)
  if(exportScope==='self'){
   if(filters?.person&&filters.person!==user.name)return Response.json({error:'Nhân viên ngoài phạm vi xuất.'},{status:403})
   filters.person=user.name
  }
 }
 const url=new URL(req.url);url.searchParams.set('module','reports')
 for(const k of ['from','to','person'])if(typeof filters?.[k]==='string')url.searchParams.set(k,filters[k])
 const settings=await db().from('nk_legacy_rows').select('data').eq('sheet_name','CAI_DAT_MA_TRAN').eq('row_no',1).maybeSingle()
 if(settings.error)return Response.json({error:'Không đọc được ngưỡng cảnh báo'},{status:503})
 const groups=[]
 for(const department of (departments.length?[...new Set<string>(departments)]:[''])){
  url.searchParams.set('department',department)
  const response=await reports(new Request(url));if(!response.ok)return response
  const data=await response.json()
  const linked:Record<SectionKey,Topic[]>={overview:['overview'],tasks:['tasks'],issues:['incidents','issues'],errors:['routine','sudden'],staff:['matrix'],content:['matrix'],opinions:['opinions'],next:['next-week']}
  const findings=[...new Set((keys as SectionKey[]).flatMap(k=>linked[k]))].map(id=>finding(id,data))
  groups.push({briefs:keys.includes('content')||keys.includes('staff')?checklistBriefs(data):[],findings,metrics:briefingMetrics(data.summary||{}),progress:departmentProgress(data.rows||[]),name:[data.reportHero?.department||data.filters?.department||department||'Toàn khoa KSNK',data.filters?.person].filter(Boolean).join(' · '),title:data.reportHero?.title||'Báo cáo giao ban KSNK',slogan:data.reportHero?.slogan||'',accent:(data.reportHero?.accent||'#17416F').slice(1),sections:sections(data,keys,settings.data?.data?.scale||defaults)})
 }
 const period=[filters?.from,filters?.to].join(' – ')
 let bytes:ArrayBuffer
 if(format==='xlsx'){
  const {Workbook}=(await import('exceljs')).default,book=new Workbook()
  for(const g of groups)for(const sec of g.sections){
   const ws=book.addWorksheet((book.worksheets.length+1)+' '+sec.title.slice(0,25))
   if(sec.title===sectionTitles.overview){
    ws.addRows([[g.title],[g.name,period],['Chỉ số','Giá trị'],...g.metrics.map(m=>[m.label,m.value]),[]])
   }
   const titleRow=ws.rowCount+4
   ws.addRows([[g.title],[g.name,period],[sec.title],sec.columns,...sec.rows])
   ws.views=[{state:'frozen',ySplit:titleRow}];ws.columns.forEach(c=>{c.width=24;c.alignment={wrapText:true}})
   ws.getRow(titleRow).font={bold:true};sec.columns.forEach((name,j)=>{if(name.endsWith('(%)'))for(let i=titleRow+1;i<=ws.rowCount;i++){const cell=ws.getCell(i,j+1);if(typeof cell.value==='number'){cell.value/=100;cell.numFmt='0.0%'}}})
  }
  for(const g of groups)if(g.briefs.length){
   const sheet=book.addWorksheet((book.worksheets.length+1)+' Kết luận bảng kiểm')
   sheet.addRows([[g.name,period],['Bảng kiểm','Tỷ lệ đạt','Kết luận','Kiến nghị','Ý kiến đã lưu'],...g.briefs.map(b=>[b.title,b.rate,b.conclusion,b.recommendation,b.opinion])])
   sheet.columns.forEach(c=>{c.width=38;c.alignment={wrapText:true}})
  }
  bytes=await book.xlsx.writeBuffer() as ArrayBuffer
 }else{
  const {default:Pptx}=await import('pptxgenjs'),deck=new Pptx();design(deck,theme as keyof typeof themes)
  let pages=0
  const next=()=>++pages
  const scale=settings.data?.data?.scale
  const emphasis=Object.fromEntries((scale?.labels||levels).map((label:string,i:number)=>[label,(scale?.colors||colors)[i]?.slice(1)]))
  for(const g of groups){
   coverSlide(deck,g.name,period,g.title,g.slogan,g.accent);next()
   for(const sec of g.sections){
    if(sec.title===sectionTitles.overview){
     summarySlide(deck,g.name,period,next(),g.metrics)
     for(let i=0;i<g.progress.length;i+=5){
      const chart=sectionSlide(deck,'Tiến độ công việc theo bộ phận',g.name,period,next())
      addProgressChart(deck,chart,g.progress.slice(i,i+5),palette(deck).blue)
     }
     if(layout==='summary')continue
    }
    if(sec.title===sectionTitles.content||sec.title===sectionTitles.staff){
     addBriefingChartSlides(deck,sec,g.name,period,next)
     if(layout==='summary'&&briefingGraphs(sec.rows,10).length)continue
    }
    const limited=layout==='summary'?sec.rows.slice(0,6):sec.rows
    const rows=limited.map(row=>row.map((v,j)=>typeof v==='number'&&sec.columns[j].endsWith('(%)')?v.toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':String(v??'—')))
    const heading=sec.title+(limited.length<sec.rows.length?' · '+limited.length+' dòng đầu':'')
    tablePages(deck,heading,g.name,period,sec.columns,rows,next,sec.rows.length,emphasis)
   }
   briefSlides(deck,g.briefs,g.name,period,next)
   actionSlides(deck,g.findings,g.name,period,next)
  }
  bytes=await deck.write({outputType:'arraybuffer'}) as ArrayBuffer
 }
 return new Response(bytes,{headers:{'Content-Type':format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/vnd.openxmlformats-officedocument.presentationml.presentation','Cache-Control':'private,no-store','Content-Disposition':'attachment; filename="giao-ban.'+format+'"'}})
}
