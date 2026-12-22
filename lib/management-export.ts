import {chartFields} from './team-script'
import type {Report} from './management-report'
import {design,sectionSlide,coverSlide,tablePages,type ThemeKey} from './slide-design'
import {addProgressChart} from './briefing-progress'
export async function generate(r:Report,ext:string,theme:ThemeKey){
 if(ext==='pptx'){
  const {default:Pptx}=await import('pptxgenjs')
  const deck=new Pptx()
  design(deck,theme)
  let n=1
  const next=()=>++n
  coverSlide(deck,r.scope,r.period,'Báo cáo điều hành KSNK',r.comparison)
  const toc=sectionSlide(deck,'Nội dung báo cáo',r.scope,r.period,next())
  const names=['Tóm tắt điều hành','Chuyển tiếp trước kỳ','Bộ phận và nguồn lực','Kết quả kế hoạch','Thực hiện công việc','Hiệu suất từng tổ','Giám sát chuyên môn','Vi phạm và sự cố','Nhân sự và KPI','Tồn tại và nguyên nhân','Kế hoạch kỳ tới','Kết luận và kiến nghị']
  names.forEach((t,i)=>toc.addText(String(i+1).padStart(2,'0')+'    '+t,{x:.8+6*Math.floor(i/6),y:2.35+i%6*.67,w:5.7,h:.54,fontSize:16,bold:true,color:'114A84',fit:'shrink'}))
  for(const c of r.chapters){
   const head=c.title.slice(0,2)
   if(!c.rows.length&&!c.note&&!c.action)continue
   if(head==='06'&&c.chart)for(let i=0;i<c.rows.length;i+=10){
    const slide=sectionSlide(deck,c.title,r.scope,r.period,next()),rows=c.rows.slice(i,i+10)
    const {label,value}=chartFields(c.headers)
    slide.addChart(c.chart==='line'?deck.ChartType.line:deck.ChartType.bar,[{name:c.headers[value],labels:rows.map(a=>a[label]),values:rows.map(a=>Number(a[value]))}],{x:.8,y:2.22,w:11.7,h:4.28,barDir:'col',chartColors:['1769E0'],showValue:true,showLegend:true,legendPos:'b'})
   }
   if(head==='03')for(let i=0;i<c.rows.length;i+=6){
    const slide=sectionSlide(deck,c.title,r.scope,r.period,next())
    addProgressChart(deck,slide,c.rows.slice(i,i+6).map(row=>({department:row[0],total:+row[1],done:+row[2],overdue:+row[3]})))
   }
   if(c.rows.length&&head!=='07'){
    tablePages(deck,c.title,r.scope,r.period,c.headers,c.rows,next)
   }
   if(c.note||c.action){
    const label=head==='07'?c.headers.map((h,i)=>h+' '+c.rows[0][i]).join('    ·    '):head==='01'?r.comparison:''
    const paragraphs=[['Kết luận và phân tích',c.note],['Kiến nghị và hướng khắc phục',c.action]].filter(a=>a[1])
    const blocks=paragraphs.flatMap(([h,t])=>Array.from({length:Math.ceil(t.length/380)},(_,j)=>[h,t.slice(j*380,j*380+380)]))
    for(let i=0;i<blocks.length;i+=2){
     const slide=sectionSlide(deck,c.title,r.scope,r.period,next())
     if(label)slide.addText(label,{x:.8,y:2.12,w:11.6,h:.38,bold:true,color:'095D80',fontSize:14,fit:'shrink'})
     blocks.slice(i,i+2).forEach(([h,t],j)=>{
      slide.addText(h,{x:.8,y:2.55+2.04*j,w:11.6,h:.38,fontSize:16,bold:true,color:j?'087464':'154F98'})
      slide.addText(t,{x:.8,y:2.97+2.04*j,w:11.6,h:1.5,fontSize:15,margin:.12,fill:{color:'EEF5FE'},color:'143858',fit:'shrink',valign:'top'})
     })
    }
   }
  }
  return deck.write({outputType:'blob'}) as Promise<Blob>
 }
 if(ext==='xlsx'){
  const {Workbook}=await import('exceljs'),book=new Workbook()
  r.chapters.forEach((c,i)=>{
   const page=book.addWorksheet((i+1)+' '+c.title.replace(/[\\/?*\[\]:]/g,' ').slice(0,25))
   page.addRows([[c.title],[r.scope,r.period,r.comparison],c.headers,...c.rows])
   if(!c.rows.length)page.addRow(['Chưa có dữ liệu'])
   page.columns.forEach((col,j)=>{col.width=j?28:38;col.alignment={wrapText:true,vertical:'middle'}})
   for(const n of [1,3]){const line=page.getRow(n);line.font={bold:true,color:{argb:'FFFFFFFF'}};line.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF124878'}};line.height=27}
   for(const line of [c.note,c.action])if(line){const row=page.addRow([line]);page.mergeCells(row.number,1,row.number,Math.max(3,c.headers.length));row.height=22*Math.ceil(line.length/75)}
   page.views=[{state:'frozen',ySplit:3}]
  })
  return new Blob([await book.xlsx.writeBuffer()])
 }
 const {Document,Paragraph,Table,TableCell,TableRow,TextRun,WidthType,Packer}=await import('docx')
 const title=(text:string)=>new Paragraph({heading:'Heading1',text})
 return Packer.toBlob(new Document({sections:[{children:[title('Báo cáo điều hành KSNK'),new Paragraph([r.scope,r.period,r.comparison].join(' · ')),...r.chapters.flatMap(c=>[title(c.title),c.rows.length?new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:[c.headers,...c.rows].map((a,i)=>new TableRow({tableHeader:!i,children:a.map(v=>new TableCell({shading:{fill:i?'F4F8FD':'103C68'},children:[new Paragraph({children:[new TextRun({text:v,size:19,bold:!i,color:i?'153B68':'FFFFFF'})]})]}))}))}):new Paragraph('Chưa có dữ liệu'),new Paragraph(c.note),new Paragraph(c.action)]),new Paragraph('Người lập báo cáo                                      Phụ trách khoa')]}]}))
}
