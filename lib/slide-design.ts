import type PptxGenJS from 'pptxgenjs'
import type {briefingMetrics} from './briefing-progress'

export const themes={
 lagoon:{name:'Xanh ngọc',base:'103B50',accent:'087D7B',pop:'FFB55F',glow:'61D6C0',blue:'3977D8',mist:'EAF7F6',purple:'7653B7'},
 iris:{name:'Tím lam',base:'28224D',accent:'6547B9',pop:'FF9877',glow:'BCACFF',blue:'5B61D8',mist:'F2EFFC',purple:'A74385'},
 ocean:{name:'Xanh dương KSNK 115',base:'1558CB',accent:'1769E0',pop:'FFD066',glow:'90D4FF',blue:'2563EB',mist:'EFF5FF',purple:'6746AE'}
} as const
export type ThemeKey=keyof typeof themes
type Deck=PptxGenJS
type Slide=PptxGenJS.Slide
type Metrics=ReturnType<typeof briefingMetrics>
const styles=new WeakMap<Deck,typeof themes[ThemeKey]>()
const ink='19334C',muted='506880'
export function design(deck:Deck,key:ThemeKey){
 deck.layout='LAYOUT_WIDE'
 deck.author='Khoa Kiểm soát nhiễm khuẩn · Bệnh viện Ngoại khoa 115 Nghệ An'
 deck.theme={headFontFace:'Arial',bodyFontFace:'Arial'}
 styles.set(deck,themes[key]||themes.ocean)
}
export function palette(deck:Deck){return styles.get(deck)||themes.ocean}
export function dateLabel(value:string){return value.replace(/(\d{4})-(\d{2})-(\d{2})/g,'$3/$2/$1')}
function label(slide:Slide,text:string,x:number,y:number,w:number,h:number,size:number,color=ink,bold=false,align:'left'|'right'|'center'='left'){
 slide.addText(text,{x,y,w,h,margin:0,align,valign:'middle',color,fontFace:'Arial',fontSize:size,bold,fit:'shrink',paraSpaceAfter:0})
}
function block(deck:Deck,s:Slide,x:number,y:number,w:number,h:number,color:string,round=false){
 s.addShape(round?deck.ShapeType.ellipse:deck.ShapeType.rect,{x,y,w,h,fill:{color},line:{transparency:100}})
}
export function coverSlide(deck:Deck,scope:string,period:string,title='Báo cáo giao ban KSNK',slogan='',accent?:string,unit?:string){
 const p=palette(deck),s=deck.addSlide()
 s.background={color:p.base}
 // The coloured circles and cross form one emblem, separate from all text.
 block(deck,s,8.48,0,4.853,7.5,p.accent)
 block(deck,s,8.96,1.82,3.9,3.9,p.glow,true)
 block(deck,s,9.43,2.29,2.96,2.96,p.base,true)
 block(deck,s,10.67,2.91,.48,1.72,'FFFFFF')
 block(deck,s,10.05,3.53,1.72,.48,'FFFFFF')
 block(deck,s,11.78,1.84,.6,.6,p.pop,true)
 block(deck,s,.72,.7,.12,.29,accent&&/^[0-9a-f]{6}$/i.test(accent)?accent:p.glow)
 label(s,unit||'BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN',1,.67,7.1,.35,14,'FFFFFF',true)
 label(s,'KHOA KIỂM SOÁT NHIỄM KHUẨN',.73,2.03,7.2,.33,14,p.glow,true)
 label(s,title,.69,2.56,7.25,1.52,40,'FFFFFF',true)
 label(s,scope,.73,4.24,7.16,.8,21,'FFFFFF')
 block(deck,s,.73,5.51,.8,.058,p.pop)
 label(s,dateLabel(period),.73,5.85,7.1,.5,19,p.pop,true)
 if(slogan)label(s,slogan,.73,6.51,7.1,.45,13,'FFFFFF')
 return s
}
export function sectionSlide(deck:Deck,title:string,scope:string,period:string,page:number){
 const p=palette(deck),s=deck.addSlide()
 const tint=/vi phạm|cố|tồn tại|lỗi|cảnh báo/i.test(title)?'B43C51':/kế hoạch|kpi|ý kiến/i.test(title)?p.purple:p.accent
 s.background={color:'FFFFFF'}
 block(deck,s,0,0,13.333,.09,tint)
 label(s,'KSNK 115',.67,.36,1.58,.28,13,tint,true)
 label(s,scope,2.28,.32,7.06,.35,12,muted)
 label(s,dateLabel(period),9.46,.32,3.21,.35,12,muted,false,'right')
 label(s,title,.65,.86,12.02,.92,25,p.base,true)
 block(deck,s,.68,1.93,1.04,.056,tint)
 block(deck,s,1.72,1.93,10.93,.022,'E0E8F0')
 label(s,'Bệnh viện Ngoại khoa 115 Nghệ An',.68,7.04,9.8,.25,10,muted)
 label(s,String(page).padStart(2,'0'),11.65,7,1,.29,12,tint,true,'right')
 return s
}
export function summarySlide(deck:Deck,scope:string,period:string,page:number,metrics:Metrics){
 const p=palette(deck)
 const s=sectionSlide(deck,'Kết quả trong kỳ',scope,period,page)
 const total=Number(metrics.find(m=>m.key==='tasks')?.value)||0
 const done=Number(metrics.find(m=>m.key==='done')?.value)||0
 const valid=total>0&&done>=0&&done<=total
 label(s,'Tỷ lệ hoàn thành',.7,2.34,4.65,.4,18,p.base,true,'center')
 if(valid){
  s.addChart(deck.ChartType.doughnut,[{name:'Công việc',labels:['Hoàn thành','Chưa hoàn thành'],values:[done,total-done]}],
   {x:1.45,y:2.96,w:3.14,h:3.14,holeSize:78,showLegend:false,showTitle:false,showValue:false,showPercent:false,chartColors:['16774E','DEE8F0']})
 }
 // The percentage is the label in the centre of the native doughnut chart.
 label(s,valid?(100*done/total).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%':'—',1.9,4.22,2.25,.58,25,p.base,true,'center')
 label(s,total?done+' / '+total+' công việc':'Chưa có công việc',.7,6.2,4.65,.4,16,muted,false,'center')
 const colors=[p.blue,'087C69','BB394B',p.purple,p.accent,'BB394B','9D5917']
 metrics.forEach((m,i)=>{
  const y=2.27+.636*i
  if(i%2===0)block(deck,s,5.85,y,6.8,.62,p.mist)
  block(deck,s,5.85,y+.09,.055,.44,colors[i])
  label(s,m.key==='plans'?'Kế hoạch tuần / tháng':m.label,6.14,y+.05,4.22,.5,15,ink)
  label(s,String(m.value),10.5,y+.04,1.88,.5,19,colors[i],true,'right')
 })
 return s
}

// Repeat the identifier on wide tables. Split long rows before creating native,
// editable tables so every slide keeps the section name, date and page number.
export function tablePages(deck:Deck,title:string,scope:string,period:string,headers:string[],rows:string[][],next:()=>number,total=rows.length,emphasis:Record<string,string>={}){
 const p=palette(deck)
 if(!rows.length){
  const s=sectionSlide(deck,title,scope,period,next())
  label(s,'Chưa có dữ liệu trong kỳ.',.72,2.55,11.85,.65,18,muted)
  return
 }
 const bands=Math.max(1,Math.ceil((headers.length-1)/4))
 for(let b=0;b<bands;b++){
  const cols=[0,...Array.from({length:4},(_,i)=>4*b+i+1).filter(i=>i<headers.length)]
  const ids=cols.map(c=>headers[c]||'Cột '+(c+1))
  const weights=ids.map((h,j)=>/^STT$|^TT$|^Số lần$/i.test(h)?.52:/nội dung|kiến nghị|công việc|lỗi|ý kiến|tiêu chí|ghi chú|tồn tại|phương án/i.test(h)?1.65:j===0?1.32:1)
  const width=weights.map(v=>v*11.98/weights.reduce((a,b)=>a+b,0))
  const lines=(t:string,j:number)=>Math.max(1,Math.ceil(t.length/Math.max(5,Math.floor((width[j]-.16)*8.3))))
  type Part={cells:string[];height:number;index:number}
  let batch:Part[]=[]
  const headerH=Math.max(.53,Math.max(...ids.map(lines))*.21+.18)
  function flush(){
   if(!batch.length)return
   const s=sectionSlide(deck,title,scope,period,next())
   const desc=(bands>1?'Nhóm cột '+(b+1)+'/'+bands+'    ·    ':'')+'Dòng '+(batch[0].index+1)+'–'+(batch[batch.length-1].index+1)+' / '+total
   label(s,desc,.69,2.13,11.96,.25,11,muted)
   const cells=[ids,...batch.map(item=>item.cells)].map((row,i)=>row.map((text,j)=>({text,options:{
     bold:i===0||j===0,color:i===0?'FFFFFF':(Object.hasOwn(emphasis,text)?emphasis[text]||ink:ink),
     fill:{color:i===0?p.base:i%2===1?p.mist:'FFFFFF'}
   }})))
   s.addTable(cells,{x:.68,y:2.57,w:11.98,colW:width,rowH:[headerH,...batch.map(item=>item.height)],fontFace:'Arial',fontSize:11.5,
    margin:[.055,.085,.055,.085],border:{pt:.45,color:'DDE7EF'},valign:'middle',autoPage:false})
   batch=[]
  }
  rows.forEach((row,index)=>{
   const values=cols.map(c=>String(row[c]??'').replace(/\s+/g,' ').trim()||'—')
   const size=values.map((_,j)=>Math.max(5,Math.floor((width[j]-.16)*8.3))*5)
   const parts=Math.max(1,...values.map((v,j)=>Math.ceil(v.length/size[j])))
   for(let i=0;i<parts;i++){
    const cells=values.map((v,j)=>i&&j===0&&v.length<=size[j]?v:v.slice(i*size[j],(i+1)*size[j]))
    const height=Math.max(.53,Math.max(...cells.map(lines))*.215+.18)
    if(batch.length>=6||headerH+height+batch.reduce((n,r)=>n+r.height,0)>4.17)flush()
    batch.push({cells,height,index})
   }
  })
  flush()
 }
}

import type {Finding} from './report-actions'
export function actionSlides(deck:Deck,items:Finding[],scope:string,period:string,next:()=>number){
 const p=palette(deck)
 const tone=(f:Finding)=>f.state==='Rà soát'?'AE3848':f.state==='Theo dõi'?p.accent:'596D82'
 for(const f of items){
  const slide=sectionSlide(deck,f.title,scope,period,next())
  label(slide,'Nhận xét chuyên môn',.7,2.14,8,.36,16,p.blue,true)
  label(slide,f.state,9.9,2.14,2.7,.36,14,tone(f),true,'right')
  label(slide,f.result,.7,2.58,11.9,.57,20,p.base,true)
  label(slide,f.analysis,.7,3.18,11.9,.76,16,ink)
  block(deck,slide,.69,4.08,11.94,1.39,p.mist)
  block(deck,slide,.69,4.08,.07,1.39,p.accent)
  label(slide,'Hướng khắc phục đề xuất',.95,4.17,11.3,.34,14,p.base,true)
  label(slide,f.action,.95,4.52,11.36,.83,16,ink)
  ;[['Đầu mối đề xuất',f.owner],['Mốc kiểm tra',f.when],['Minh chứng cần có',f.proof]].forEach(([k,v],i)=>{
   const x=[.7,4.4,7.86][i],w=[3.54,3.28,4.73][i]
   label(slide,k,x,5.72,w,.3,13,p.blue,true)
   label(slide,v,x,6.06,w,.71,13,ink)
  })
 }
 if(!items.length)return
 const urgent=items.filter(f=>f.state==='Rà soát'),missing=items.filter(f=>f.state==='Chưa đánh giá')
 const queue=urgent.length?urgent:missing.length?missing:items
 for(let j=0;j<queue.length;j+=4){
  const s=sectionSlide(deck,j===0?'Kết luận và kiến nghị':'Theo dõi khắc phục · tiếp theo',scope,period,next())
  label(s,items.length+' mục đã chọn   /   '+urgent.length+' cần rà soát   /   '+missing.length+' chưa đánh giá   /   '+(items.length-urgent.length-missing.length)+' theo dõi',.74,2.12,11.8,.4,16,p.base,true)
  queue.slice(j,j+4).forEach((f,i)=>{
   const y=2.65+i*.94
   block(deck,s,.7,y,.055,.83,tone(f))
   label(s,f.title,.91,y,3.6,.8,14,p.base,true)
   label(s,f.action,4.6,y,7.9,.8,13,ink)
  })
  label(s,'Khi chốt giao ban, xác nhận người nhận việc, ngày hoàn tất và minh chứng tái kiểm.',.74,6.53,11.8,.35,13,p.accent,true)
 }
}
