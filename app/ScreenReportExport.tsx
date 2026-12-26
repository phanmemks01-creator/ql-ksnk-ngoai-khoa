'use client'

import type {Series,View} from './components/briefing/Briefing'
import {meetingColumns} from '../lib/meeting-columns'
import {chartPageSize,matrixPlot} from '../lib/matrix-slides'
import {briefSlides,type ChecklistBrief} from '../lib/checklist-brief'
import {chartSlides,type SlidePlan} from '../lib/studio-slides'
import type {Finding} from '../lib/report-actions'
import {actionSlides,coverSlide,design,sectionSlide,summarySlide,tablePages,themes,type ThemeKey} from '../lib/slide-design'
import {Download,Eye} from 'lucide-react'
import {addProgressChart,briefingMetrics,type ProgressRow} from '../lib/briefing-progress'
import {useState,type RefObject} from 'react'
import {captureVisibleReportCharts,fitChartImage} from '../lib/report-chart-capture'
import {reportPhotoCandidates,readReportPhoto,type ReportPhoto} from '../lib/report-evidence-export'

type Region={id:string;label:string}
type ExportMode='summary'|'detailed'
const BLUE='153E68',RED='CF4554',PEACH='11A18B',INK='1D334C',GREY='62748B',LIGHT='F2F6FC'
const PAGE_ROWS=6

function shortened(value:unknown,max=150):string{
 const text=String(value??'').replace(/\s+/g,' ').trim()
 return text.length>max?text.slice(0,max-1).trimEnd()+'…':text
}
function shown(el:HTMLElement):boolean{
 return el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'
}
function cellText(el:HTMLElement):string{
 const clone=el.cloneNode(true) as HTMLElement
 const originals=Array.from(el.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea'))
 clone.querySelectorAll('input,select,textarea').forEach((control,i)=>{
  const original=originals[i]
  const value=original instanceof HTMLSelectElement?original.selectedOptions[0]?.textContent:original?.value
  control.replaceWith(document.createTextNode(value||''))
 })
 clone.querySelectorAll('button,script,style,svg,input,select,textarea,.report-row-evidence,.evidence-links,.report-autosave-hint').forEach(node=>node.remove())
 clone.querySelectorAll('br,div,p,small,span,strong,b').forEach(el=>el.after(' '))
 return clone.textContent?.replace(/\s+/g,' ').trim()||'—'
}
function formatPeriod(period:string){
 return period.replace(/(\d{4})-(\d\d)-(\d\d)/g,(_s,y,m,d)=>d+'/'+m+'/'+y)
}
function fileSafe(value:string){return value.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,64)||'bao-cao'}
function write(slide:any,text:string,x:number,y:number,w:number,h:number,size:number,color=INK,bold=false,align:'left'|'center'|'right'='left'){
 slide.addText(shortened(text,400),{x,y,w,h,fontFace:'Arial',fontSize:size,color,bold,align,
  margin:0,breakLine:false,fit:'shrink',valign:'mid'})
}
function fillEmpty(slide:any,reason:string,pptx:any){
 slide.addShape(pptx.ShapeType.roundRect,{x:.7,y:2.72,w:11.9,h:1.05,line:{color:'D7E0F0'},fill:{color:LIGHT},radius:.08})
 write(slide,reason,.92,3.01,11.4,.43,17,GREY,false,'center')
}
function getTables(card:HTMLElement){
 return Array.from(card.querySelectorAll('table')).filter(table=>shown(table as HTMLElement)).map(table=>{
  const all=Array.from(table.rows).filter(row=>shown(row))
  const header=table.tHead?.rows[0]||all[0]
  const columns=header?Array.from(header.cells).map(cell=>cellText(cell)):[]
  const body=table.tBodies.length?Array.from(table.tBodies).flatMap(b=>Array.from(b.rows)):all.slice(1)
  const rows=body.filter(r=>shown(r)&&!r.querySelector('.empty-cell')&&!(r.cells.length===1&&r.cells[0].colSpan>1&&/^(chưa|không) có/i.test(cellText(r)))).map(r=>Array.from(r.cells).map(c=>cellText(c)))
  return {columns,rows}
 }).filter(t=>t.columns.length||t.rows.length)
}
function getNotes(card:HTMLElement){
 const selection=card.querySelectorAll<HTMLElement>('h4,h5,p,li,.brief-counts>div,.report-matrix-metrics>div,.cssd-metric-grid>div,.report-kpi-summary>div')
 const notes=Array.from(selection).filter(el=>shown(el)&&!el.closest('table')&&!el.closest('.ks-action,button,.report-autosave-hint,.toolbar-line,.report-matrix-multiselect'))
  .map(el=>shortened(cellText(el),175)).filter(x=>x.length>2&&!/^(tích chọn |không có mẫu phiếu|chưa có dữ liệu|không có dữ liệu)/i.test(x))
 return [...new Set(notes)].slice(0,36)
}
function addChartPages(pptx:any,card:HTMLElement,heading:string,scope:string,period:string,inc:()=>number,selectedCharts?:Set<number>){
 const snapshots=captureVisibleReportCharts(card,heading).filter((_,index)=>!selectedCharts||selectedCharts.has(index))
 for(const snapshot of snapshots){
  const plot=snapshot.native
  const count=plot?.chart.labels.length||1
  const size=plot?chartPageSize(plot.chart,plot.kind):1
  for(let start=0;start<count;start+=size){
  const slide=sectionSlide(pptx,heading,scope,period,inc())
  write(slide,shortened(snapshot.title,100),.73,2.24,11.8,.40,17,BLUE,true)
  let chartTop=2.82
  if(snapshot.metrics.length){
   const n=snapshot.metrics.length,gap=.13,width=(11.87-(n-1)*gap)/n
   snapshot.metrics.forEach((metric,i)=>{
    const x=.73+i*(width+gap)
    slide.addShape(pptx.ShapeType.roundRect,{x,y:2.75,w:width,h:.75,
     rectRadius:.06,line:{color:'D7E2F5'},fill:{color:LIGHT}})
    write(slide,metric.label,x+.10,2.85,width-.20,.19,10,GREY,true)
    write(slide,metric.value,x+.10,3.13,width-.20,.24,18,BLUE,true)
   })
   chartTop=3.65
  }
  const availableHeight=6.68-chartTop
  if(plot){
   matrixPlot(pptx,slide,plot.chart,plot.kind,start,size,{x:.72,y:chartTop,w:11.9,h:availableHeight})
  }else{
  const image=fitChartImage(snapshot.ratio,11.9,availableHeight)
  // Preserve the actual chosen Chart.js type, ranking, labels and colour
  // through a PNG snapshot; tables remain separately editable PPT elements.
  slide.addImage({data:snapshot.png,x:.72+(11.9-image.w)/2,
   y:chartTop+(availableHeight-image.h)/2,w:image.w,h:image.h})
  }
  const range=count>size?' · '+(start+1)+'–'+Math.min(start+size,count)+' / '+count:''
  write(slide,shortened(snapshot.caption,148)+range,.75,6.77,11.8,.16,9,GREY)
 }
 }
 return snapshots.length
}
/**
 * Evidence slide: original image with source item and responsible department.
 * Two photographs per page keep the layout legible on 16:9 meeting screens.
 */
function addEvidenceSlide(pptx:any,heading:string,scope:string,period:string,
 images:Array<{photo:ReportPhoto;data:string;ratio:number}>,inc:()=>number,layout:1|2|4){
 const slide=sectionSlide(pptx,heading+' · ẢNH MINH CHỨNG',scope,period,inc())
 write(slide,'ẢNH MINH CHỨNG THỰC TẾ',.73,2.27,10.7,.3,16,BLUE,true)
 const cols=layout===1?1:2,rows=layout===4?2:1,gap=.16,totalW=11.91,totalH=3.96,top=2.69;
 const boxWidth=(totalW-(cols-1)*gap)/cols,boxHeight=(totalH-(rows-1)*gap)/rows;
 images.forEach(({photo,data,ratio},i)=>{
  const x=.71+(i%cols)*(boxWidth+gap),y=top+Math.floor(i/cols)*(boxHeight+gap),captionH=rows===2?.50:.68;
  slide.addShape(pptx.ShapeType.roundRect,{x,y,w:boxWidth,h:boxHeight,rectRadius:.09,line:{color:'D5E2F1',width:1},fill:{color:'F8FAFD'}});
  const availH=boxHeight-captionH-.16,fitted=fitChartImage(ratio,boxWidth-.24,availH);
  slide.addImage({data,x:x+(boxWidth-fitted.w)/2,y:y+.08+(availH-fitted.h)/2,w:fitted.w,h:fitted.h});
  write(slide,shortened(photo.title,layout===4?74:125),x+.12,y+boxHeight-captionH,boxWidth-.24,captionH*.57,layout===4?10:12,INK,true);
  if(photo.context)write(slide,shortened(photo.context,90),x+.12,y+boxHeight-captionH*.39,boxWidth-.24,captionH*.29,9,GREY);
 })
}
async function addEvidencePages(pptx:any,card:HTMLElement,heading:string,scope:string,period:string,
 maxImages:number,inc:()=>number,layout:1|2|4,excluded:Set<string>){
 const candidates=reportPhotoCandidates(card).filter(photo=>!excluded.has(photo.url))
 const loaded:Array<{photo:ReportPhoto;data:string;ratio:number}>=[]
 const errors:string[]=[]
 for(const photo of candidates.slice(0,maxImages)){
  try{
   const image=await readReportPhoto(photo.url)
   loaded.push({photo,...image})
  }catch(err){
   errors.push(shortened(photo.title,70)+': '+(err instanceof Error?err.message:'Không tải được'))
  }
 }
 for(let i=0;i<loaded.length;i+=layout)addEvidenceSlide(pptx,heading,scope,period,loaded.slice(i,i+layout),inc,layout)
 return {count:loaded.length,skipped:Math.max(0,candidates.length-maxImages),errors}
}
function addTablePages(pptx:any,heading:string,scope:string,period:string,table:{columns:string[];rows:string[][]},limit:number,inc:()=>number){
 const headers=table.columns.length?table.columns:table.rows[0]?.map((_,i)=>'Cột '+(i+1))||[]
 const rows=table.rows.slice(0,limit)
 const arranged=meetingColumns(headers,rows)
 tablePages(pptx,heading,scope,period,arranged.columns,arranged.rows,inc,table.rows.length)
 return Math.max(0,table.rows.length-rows.length)
}
export default function ScreenReportExport({view='combined',remark='',series=[],briefs=[],matrixIds=[],packet,planRef,findings=[],root,regions,scope,period,canExport,progress,summary,theme,setTheme}:{
 view?:View;remark?:string;series?:Series[];briefs?:ChecklistBrief[];matrixIds?:number[];packet?:import("../lib/team-script").Packet;planRef?:RefObject<SlidePlan|null>;findings?:Finding[];root:RefObject<HTMLDivElement|null>;regions:Region[];scope:string;period:string;canExport:boolean;progress:ProgressRow[];summary:Record<string,number>;theme:ThemeKey;setTheme:(value:ThemeKey)=>void
}){
 const plan=planRef?.current
 const [withTeam,setTeam]=useState(view==='combined')
 const [combine,attach]=useState(!!plan?.active)
 const [chosenRegions,setChosenRegions]=useState<string[]|null>(null),[mode,setMode]=useState<ExportMode>(view==='charts'?'summary':'detailed'),[includePhotos,setIncludePhotos]=useState(view==='combined')
 const [includeCharts,setIncludeCharts]=useState(view!=='details'),[includeTables,setIncludeTables]=useState(view!=='charts'),[includeOverview,setIncludeOverview]=useState(view!=='details'),[photoLayout,setPhotoLayout]=useState<1|2|4>(2)
 const [preview,setPreview]=useState(false),[previewCharts,setPreviewCharts]=useState<Array<{key:string;region:string;index:number;title:string;png:string}>>([]),[previewPhotos,setPreviewPhotos]=useState<ReportPhoto[]>([]),[excludedCharts,setExcludedCharts]=useState<string[]>([]),[excludedPhotos,setExcludedPhotos]=useState<string[]>([])
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const selectedIds=new Set(chosenRegions===null?regions.map(r=>r.id):chosenRegions.filter(id=>regions.some(r=>r.id===id)))
 const [skipForms,skip]=useState<number[]>([])
 const available=briefs.map((b,i)=>({b,i})).filter(({i})=>selectedIds.has('checklists')||selectedIds.has('matrix')&&matrixIds.includes(i))
 const included=available.filter(({i})=>!skipForms.includes(i)).map(({b})=>b)
 const getTargets=()=>Array.from(root.current?.querySelectorAll<HTMLElement>('[data-report-region]')||[]).filter(card=>shown(card)&&selectedIds.has(card.dataset.reportRegion||''))
 function inspect(){try{const charts:Array<{key:string;region:string;index:number;title:string;png:string}>=[],photos=new Map<string,ReportPhoto>();for(const card of getTargets()){const id=card.dataset.reportRegion||'';const title=regions.find(r=>r.id===id)?.label||'Biểu đồ';if(includeCharts)captureVisibleReportCharts(card,title).forEach((s,index)=>charts.push({key:id+':'+index,region:id,index,title:s.title,png:s.png}));if(includePhotos)reportPhotoCandidates(card).forEach(p=>photos.set(p.url,p));}setPreviewCharts(charts);setPreviewPhotos([...photos.values()]);setExcludedCharts([]);setExcludedPhotos([]);setPreview(true);setError('')}catch(e){setError(e instanceof Error?e.message:'Không tải được bản xem trước')}}
 async function download(){
  if(!canExport||!root.current||busy)return
  const targets=getTargets()
  if(!targets.length&&view!=='charts'){setError('Chưa có vùng báo cáo đang hiển thị để xuất.');return}
  setBusy(true);setError('');setNotice('')
  try{
   const {default:PptxGenJS}=await import('pptxgenjs')
   const pptx=new PptxGenJS()
   design(pptx,theme)
   pptx.author='Khoa Kiểm soát nhiễm khuẩn – Bệnh viện Ngoại khoa 115 Nghệ An'
   pptx.subject='Báo cáo theo các mục và bộ lọc đang hiển thị'
   pptx.title='Báo cáo giao ban KSNK – '+formatPeriod(period)
   let pages=0,omitted=0,chartCount=0,photoCount=0
   let remainingPhotos=mode==='summary'?20:40
   const photoWarnings:string[]=[]
   const next=()=>++pages
   coverSlide(pptx,scope,period);next()
   const agenda=sectionSlide(pptx,'Nội dung giao ban',scope,period,next())
   const sections=regions.filter(r=>selectedIds.has(r.id))
   sections.forEach((r,i)=>write(agenda,String(i+1).padStart(2,'0')+'   '+r.label,.8+Math.floor(i/7)*6,2.36+i%7*.59,5.7,.52,14,i%2?BLUE:INK,true))
   const extra=combine&&plan?.entries.length?plan:null
   if(packet&&withTeam){
    write(agenda,'Báo cáo riêng của tổ · '+packet.blocks.length+' bảng phân tích',.8,6.16,11.5,.35,13,BLUE,true)
   }
   if(extra)write(agenda,'Chuyên đề bổ sung · '+extra.entries.length+' biểu đồ theo bố cục đã chọn',.8,6.55,11.5,.35,13,BLUE,true)
   if(includeOverview&&selectedIds.has('overview')){
    summarySlide(pptx,scope,period,next(),briefingMetrics(summary))
    if(summary.taskTotal>0)chartCount++
   }
   if(includeCharts&&selectedIds.has('overview')){
    for(let start=0;start<progress.length;start+=5){
     const slide=sectionSlide(pptx,'Tiến độ công việc theo bộ phận',scope,period,next())
     addProgressChart(pptx,slide,progress.slice(start,start+5),themes[theme].blue);chartCount++
    }
   }
   if(packet&&withTeam)chartCount+=(await import('../lib/team-export')).teamSlides(pptx,packet,period,next)
   if(includeCharts)for(const item of series.filter(s=>selectedIds.has(s.id))){
    for(let i=0;i<item.labels.length;i+=8){
     const slide=sectionSlide(pptx,item.title,scope,period,next())
     slide.addChart(pptx.ChartType.bar,[{name:item.title,labels:item.labels.slice(i,i+8),values:item.values.slice(i,i+8)}],{x:.75,y:2.25,w:11.7,h:4.35,barDir:'bar',showValue:true,chartColors:[themes[theme].blue],catAxisLabelFontSize:11,showLegend:false})
     chartCount++
    }
   }
   const limit=mode==='summary'?12:Number.MAX_SAFE_INTEGER
   if(extra){
    chartSlides(pptx,extra,scope,period,next)
    chartCount+=extra.entries.reduce((n,e)=>n+Math.ceil(e.keys.length/8),0)
   }
   for(const card of targets){
    const item=regions.find(r=>r.id===card.dataset.reportRegion)
    const heading=item?.label||card.querySelector('h3')?.textContent||'Nội dung giám sát KSNK'
    if(includeCharts){const id=card.dataset.reportRegion||'';const all=captureVisibleReportCharts(card,heading);const keep=new Set(all.map((_,i)=>i).filter(i=>!excludedCharts.includes(id+':'+i)));chartCount+=addChartPages(pptx,card,heading,scope,period,next,keep)}
   }
   for(const card of targets){
    const heading=regions.find(r=>r.id===card.dataset.reportRegion)?.label||'Minh chứng'
    if(includePhotos){
     const photos=await addEvidencePages(pptx,card,heading,scope,period,remainingPhotos,next,photoLayout,new Set(excludedPhotos))
     remainingPhotos=Math.max(0,remainingPhotos-photos.count)
     photoCount+=photos.count
     omitted+=photos.skipped
     photoWarnings.push(...photos.errors)
    }
   }
   for(const card of targets){
    const heading=(mode==='summary'&&['issues','incidents','next-week'].includes(card.dataset.reportRegion||'')?'':'Phụ lục · ')+(regions.find(r=>r.id===card.dataset.reportRegion)?.label||'Số liệu chi tiết')

    if(!includeTables)continue;
    const tables=getTables(card)
    if(tables.length){
     let budget=limit
     for(const table of tables){
      if(!table.rows.length)continue
      if(budget<=0){omitted+=table.rows.length;continue}
      const allocated=Math.min(table.rows.length,budget)
      omitted+=addTablePages(pptx,heading,scope,period,table,allocated,next)
      budget-=allocated
     }
    }else{
     const notes=getNotes(card)
     if(!notes.length)continue
     const content=notes.filter(x=>!x.includes('tự động lưu')).slice(0,limit)
     omitted+=Math.max(0,notes.length-content.length)
     for(let start=0;start<content.length;start+=PAGE_ROWS){
      const slide=sectionSlide(pptx,heading,scope,period,next())
      content.slice(start,start+PAGE_ROWS).forEach((note,i)=>{
       const y=2.47+i*.69
       slide.addShape(pptx.ShapeType.roundRect,{x:.7,y,w:11.95,h:.60,line:{color:'DFE6F2'},fill:{color:i%2===0?LIGHT:'FFFFFF'}})
       slide.addShape(pptx.ShapeType.rect,{x:.7,y,w:.055,h:.60,line:{color:i%2===0?BLUE:PEACH},fill:{color:i%2===0?BLUE:PEACH}})
       write(slide,note,.94,y+.11,11.37,.35,14,INK,i===0)
      })
     }
    }
   }
   if(omitted){
    const s=sectionSlide(pptx,'GHI CHÚ GIỚI HẠN TRÌNH CHIẾU',scope,period,next())
    fillEmpty(s,'Có '+omitted+' dòng hoặc ảnh ngoài giới hạn trình chiếu; xem đầy đủ trong hệ thống.',pptx)
   }
   if(photoWarnings.length){const s=sectionSlide(pptx,'MINH CHỨNG CHƯA TẢI ĐƯỢC',scope,period,next());write(s,'Có '+photoWarnings.length+' ảnh không thể đưa vào PowerPoint.',.8,2.45,11.7,.45,21,RED,true);photoWarnings.slice(0,5).forEach((warning,i)=>write(s,warning,.85,3.1+i*.58,11.5,.48,13,GREY));}
   if(includeTables)briefSlides(pptx,included,scope,period,next)
   const decisions=findings.filter(f=>selectedIds.has(f.id))
   if(includeTables&&remark.trim())for(let i=0;i<remark.length;i+=600){
    const opinion=sectionSlide(pptx,'Ý kiến giao ban đã lưu',scope,period,next())
    opinion.addText(remark.slice(i,i+600),{x:.8,y:2.4,w:11.7,h:4.3,fontSize:16,color:INK,fit:'shrink'})
   }
   if(includeTables&&extra?.notes.trim()){
    const note=sectionSlide(pptx,'Ghi chú của người lập báo cáo',scope,period,next())
    note.addText(extra.notes.trim(),{x:.82,y:2.31,w:11.56,h:4.32,fontSize:17,color:INK,fit:'shrink'})
   }
   if(includeTables)actionSlides(pptx,decisions,scope,period,next)
   if(pages===2)throw Error('Chưa có số liệu phù hợp với các mục đã chọn.')
   if(includeTables&&!decisions.length&&includeOverview&&selectedIds.has('overview')){
    const conclusion=sectionSlide(pptx,'Nhận xét và kết luận',scope,period,next())
    const overdue=Number(summary.overdue||0)
    const notes=['Đã hoàn thành '+(summary.taskDone||0)+' / '+(summary.taskTotal||0)+' công việc trong phạm vi báo cáo.',
      overdue?'Còn '+overdue+' việc quá hạn. Rà soát nguyên nhân và thống nhất hạn xử lý.':'Không ghi nhận công việc quá hạn trong dữ liệu đã chọn.',
      'Giám sát ghi nhận '+(summary.checklistForms||0)+' phiếu và '+(summary.violationCount||0)+' vi phạm.',
      'Giao ban tiếp theo · Đối chiếu kết quả khắc phục và minh chứng với từng tổ.']
    notes.forEach((v,i)=>write(conclusion,v,.9,2.4+i,11.5,.85,18,i===1&&overdue?RED:INK,i===1))
   }
   const fileName='Bao-cao-KSNK-'+fileSafe(period)+'-'+theme+'-'+mode+'.pptx'
   await pptx.writeFile({fileName})
   setNotice('Đã tạo '+pages+' slide, '+chartCount+' biểu đồ và '+photoCount+' ảnh minh chứng. '+
    (omitted?'Đã rút gọn '+omitted+' mục theo chế độ trình chiếu. ':'')+
    (photoWarnings.length?'Có '+photoWarnings.length+' ảnh không thể xuất (quyền truy cập/tệp không hợp lệ): '+photoWarnings.slice(0,3).join(' | '):'Ảnh đã được kiểm tra quyền trước khi đưa vào báo cáo.'))
  }catch(e){setError(e instanceof Error?'Xuất PowerPoint thất bại: '+e.message:'Không xuất được PowerPoint.')}
  finally{setBusy(false)}
 }
 return <section className="panel-card screen-export" aria-label="Xuất PowerPoint theo nội dung đang hiển thị">
  <div className="screen-export-controls">
   <div className="theme-picker" role="group" aria-label="Màu PowerPoint">
    {(Object.keys(themes) as ThemeKey[]).map(key=>{
      const t=themes[key]
      return <button type="button" key={key} aria-pressed={theme===key} disabled={busy} onClick={()=>setTheme(key)}>
       <span className="slide-swatch" style={{background:'#'+t.base}} aria-hidden="true">KSNK 115<i style={{background:'#'+t.glow}}/><i style={{background:'#'+t.pop}}/></span>
       {t.name}
      </button>
    })}
   </div>
   {!!available.length&&<details className="ks-plan"><summary>Nhận xét chuyên môn từng bảng kiểm · {included.length}/{available.length}</summary>
   {available.map(({b,i})=><label key={i} style={{display:'block'}}><input type="checkbox" disabled={busy} checked={!skipForms.includes(i)} onChange={e=>skip(e.target.checked?skipForms.filter(x=>x!==i):[...skipForms,i])}/> {b.title} · {b.rate}</label>)}</details>}
   {packet&&<div className="ks-plan"><label><input type="checkbox" disabled={busy} checked={withTeam} onChange={e=>setTeam(e.target.checked)}/> Ghép báo cáo tổ, kết luận và hướng khắc phục</label>{packet.blocks.map((b,i)=><p key={i}>{b.title} · {b.rows.length} dòng {b.chart?' · Biểu đồ chỉnh sửa được':''}</p>)}</div>}
   {plan&&plan.entries.length>0&&<div className="ks-plan"><label><input type="checkbox" checked={combine} disabled={busy} onChange={e=>attach(e.target.checked)}/> Ghép {plan.entries.length} biểu đồ tùy chỉnh và nhận xét vào bản giao ban</label>
    {combine&&<><p>Nhóm biểu đồ bổ sung độc lập với danh sách mục chi tiết bên dưới. Kiểm tra nội dung trước khi xuất.</p><ol>{plan.entries.map(e=><li key={e.i}>{e.title} · {Math.ceil(e.keys.length/8)} slide</li>)}</ol></>}</div>}
   <details className="report-export-section-picker"><summary>Nội dung đưa vào tệp · {selectedIds.size}/{regions.length} mục</summary><div className="report-export-pick-list">
    <div className="report-export-pick-actions"><button type="button" className="edit-btn" onClick={()=>{setChosenRegions(null);setPreview(false)}} disabled={busy}>Chọn tất cả</button><button type="button" className="filter-reset" onClick={()=>{setChosenRegions([]);setPreview(false)}} disabled={busy}>Bỏ chọn</button></div>
    {regions.map(r=><label key={r.id}><input type="checkbox" checked={selectedIds.has(r.id)} disabled={busy} onChange={e=>{const next=new Set(selectedIds);if(e.target.checked)next.add(r.id);else next.delete(r.id);setChosenRegions([...next]);setPreview(false);setExcludedCharts([]);setExcludedPhotos([])}}/> {r.label}</label>)}
   </div></details>
   {includeCharts&&<details><summary>Biểu đồ có thể chỉnh sửa trong PowerPoint</summary>{series.filter(s=>selectedIds.has(s.id)).map(s=><p key={s.id}>{s.title} · {s.values.length} nhóm</p>)}</details>}
   <p>Chế độ đang xem · {view==='charts'?'Biểu đồ':view==='details'?'Chi tiết':'Tổng hợp'}</p>
   <label>Chế độ trình chiếu<select value={mode} onChange={e=>{const next=e.target.value as ExportMode;setMode(next);setIncludeTables(view!=='charts'&&next==='detailed')}} disabled={busy}><option value="summary">Giao ban nhanh</option><option value="detailed">Chi tiết kèm phụ lục</option></select></label>
   <label>Bố cục ảnh trên slide<select value={photoLayout} disabled={busy||!includePhotos} onChange={e=>setPhotoLayout(Number(e.target.value) as 1|2|4)}><option value={1}>1 ảnh lớn</option><option value={2}>2 ảnh cân đối</option><option value={4}>4 ảnh dạng lưới</option></select></label>
   <div className="report-export-options">{([['Tổng quan',includeOverview,setIncludeOverview],['Biểu đồ',includeCharts,setIncludeCharts],['Phụ lục bảng và ghi chú',includeTables,setIncludeTables],['Ảnh minh chứng',includePhotos,setIncludePhotos]] as const).map(([label,checked,change])=><label key={label} className="screen-export-photos"><input type="checkbox" checked={checked&&(label!=='Tổng quan'||selectedIds.has('overview'))} disabled={busy||(view==='charts'&&label==='Phụ lục bảng và ghi chú')||(label==='Tổng quan'&&!selectedIds.has('overview'))} onChange={e=>{change(e.target.checked);setPreview(false);setExcludedCharts([]);setExcludedPhotos([])}}/> {label}</label>)}</div>
   {!!findings.length&&<details><summary>Kết luận &amp; phân tích · Hướng khắc phục ({findings.filter(f=>selectedIds.has(f.id)).length} mục)</summary>{findings.filter(f=>selectedIds.has(f.id)).map(f=><div key={f.id}><b>{f.title}</b><p>{f.result} {f.analysis}</p><p>{f.action}</p></div>)}</details>}
   <small className="export-hint">Khổ rộng 16:9 · Tối đa {mode==='summary'?'12 dòng mỗi mục và 20 ảnh':'40 ảnh, đầy đủ các dòng của bảng hiển thị'}.{mode==='summary'&&!includeTables?' Không kèm bảng chi tiết.':''}</small>
   <div className="report-export-buttons"><button type="button" className="edit-btn" disabled={busy||!selectedIds.size} onClick={inspect}><Eye size={16}/>Xem trước và chọn ảnh</button><button type="button" className="add-btn" disabled={!canExport||busy||!selectedIds.size||!((includeOverview&&selectedIds.has('overview'))||includeCharts||includeTables||includePhotos||findings.length)} onClick={download}><Download size={16}/>{busy?'Đang tạo tệp…':'Tải PowerPoint (.pptx)'}</button></div>
  </div>
  {preview&&<div className="report-export-preview"><div className="report-export-preview-head"><div><strong>Xem trước nội dung trình chiếu</strong><small>16:9 · {previewCharts.length-excludedCharts.length+(includeOverview&&selectedIds.has('overview')&&summary.taskTotal>0?1:0)+(includeCharts&&selectedIds.has('overview')?Math.ceil(progress.length/5):0)} biểu đồ · {previewPhotos.length-excludedPhotos.length} ảnh được chọn; xuất theo giới hạn và quyền hiện tại. Bản xem trước lấy dữ liệu đang hiển thị.</small></div><button type="button" className="filter-reset" onClick={()=>setPreview(false)}>Đóng</button></div><div className="report-export-preview-grid"><div className="report-export-slide-thumb" style={{background:'#'+themes[theme].base}}><b>Báo cáo giao ban KSNK</b><span>{formatPeriod(period)}</span><span>{scope}</span></div>{includeCharts&&selectedIds.has('overview')&&progress.length>0&&<div className="report-export-preview-card"><b>Tiến độ theo bộ phận</b><small>{progress.length} bộ phận · biểu đồ thanh</small></div>}{previewCharts.map(c=><label key={c.key} className="report-export-preview-card"><input type="checkbox" checked={!excludedCharts.includes(c.key)} disabled={busy} onChange={e=>setExcludedCharts(previous=>e.target.checked?previous.filter(k=>k!==c.key):[...previous,c.key])}/><b>{c.title}</b><img src={c.png} alt={c.title}/></label>)}{previewPhotos.map(p=><label key={p.url} className="report-export-preview-card"><input type="checkbox" checked={!excludedPhotos.includes(p.url)} disabled={busy} onChange={e=>setExcludedPhotos(previous=>e.target.checked?previous.filter(k=>k!==p.url):[...previous,p.url])}/><b>{p.title}</b><img src={p.url} alt={p.filename} loading="lazy" onError={e=>{e.currentTarget.style.display='none'}}/><small>{p.context}</small></label>)}</div></div>}
  {!canExport&&<p role="status">Chưa được cấp quyền xuất báo cáo. Quản trị viên có thể bật quyền trong Cài đặt → Phân quyền báo cáo.</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </section>
}
