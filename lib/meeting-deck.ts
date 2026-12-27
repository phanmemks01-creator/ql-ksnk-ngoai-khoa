import type {Card} from './meeting-cards'
import type Pptx from 'pptxgenjs'

function split(s:string,size:number){
 const parts:string[]=[]
 let rest=s.trim()
 while(rest.length>size){
  const cut=rest.lastIndexOf(' ',size)
  const n=cut>size*.6?cut:size
  parts.push(rest.slice(0,n));rest=rest.slice(n).trimStart()
 }
 parts.push(rest)
 return parts
}
const room=6.42
function rowHeight(item:Card['items'][number]){
 if(item.ratio!=null)return item.label.length>34 ? .59:.39
 return Math.min(1.3,.44+.2*Math.max(Math.floor(item.label.length/64),Math.floor(item.detail.length/43)))
}
function noteHeight(note:string){return note.trim().length? .20+.23*Math.ceil(note.length/93):0}
function height(c:Card){
 return .90+(c.headline?1.38:0)+(c.mix?.length? .48:0)+c.items.reduce((h,a)=>h+rowHeight(a),0)+noteHeight(c.note)
}
export function pagesOf(cards:Card[]){
 const pages:Card[][]=[]
 let free=0
 function put(c:Card){
  const size=height(c)
  if(free<size){pages.push([]);free=room}
  pages[pages.length-1].push(c)
  free-=size
 }
 for(const source of cards){
  const c={...source}
  if(c.plot){
   const plot=c.plot
   for(let i=0;i<plot.values.length;i+=31){
    pages.push([{...c,items:[],note:!c.items.length&&c.note.length<=114?c.note:'',title:c.title+(i?' · tiếp theo':''),plot:{...plot,labels:plot.labels.slice(i,i+31),values:plot.values.slice(i,i+31)}}])
   }
   free=0
   delete c.plot
   if(!c.items.length&&c.note.length<=114)continue
  }
  if(c.period)free=0
  const notes=split(c.note.replace(/\s+/g,' '),620)
  const items=c.items.flatMap(item=>{
   const labels=split(item.label,item.ratio==null?180:72),details=split(item.detail,item.ratio==null?108:18)
   return Array.from({length:Math.max(labels.length,details.length)},(_,i)=>({...item,label:labels[i]||'',detail:details[i]||''}))
  })
  let index=0
  do{
   const part:Card={...c,headline:index?undefined:c.headline,items:[],title:c.title+(index?' · tiếp theo':''),note:'',mix:index?[]:c.mix}
   while(items.length&&height(part)+rowHeight(items[0])<=room){
    if(items.length===1&&part.items.length&&height(part)+rowHeight(items[0])+noteHeight(notes[0]||'')>room)break
    part.items.push(items.shift()!)
   }
   if(!items.length&&notes.length&&height(part)+noteHeight(notes[0])<=room)part.note=notes.shift()!
   put(part)
   index++
  }while(items.length||notes.length)
  if(c.period)free=0
 }
 return pages
}
export function drawDeck(ppt:Pptx,pages:Card[][],scope:string,period:string){
 ppt.layout='LAYOUT_WIDE'
 ppt.author='Khoa Kiểm soát nhiễm khuẩn'
 const navy='193A78',blue='305893',red='C53A32',grey='50627B',white='FFFFFF'
 pages.forEach((cards,p)=>{
  const slide=ppt.addSlide()
  const box=(x:number,y:number,w:number,h:number,color:string)=>slide.addShape(ppt.ShapeType.rect,{x,y,w,h,fill:{color},line:{transparency:100}})
  const label=(s:string,x:number,y:number,w:number,h:number,fontSize=12,color=navy,bold=false,align:'left'|'right'|'center'='left')=>slide.addText(s,{x,y,w,h,fontFace:'Arial',fontSize,color,bold,align,margin:0,valign:'middle',fit:'shrink',paraSpaceAfter:0,paraSpaceBefore:0})
  box(0,0,13.333,.045,navy)
  slide.addShape(ppt.ShapeType.ellipse,{x:.21,y:.13,w:.43,h:.43,line:{color:red,width:1.6},fill:{color:white}})
  label('115',.21,.13,.43,.43,12,red,true,'center')
  label('BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN',.75,.1,3.65,.26,11,navy,true)
  label('KHOA KIỂM SOÁT NHIỄM KHUẨN',.75,.36,3.6,.2,9,grey)
  label(cards.every(c=>c.region==='matrix')?'GIÁM SÁT CHUYÊN MÔN':'BÁO CÁO GIAO BAN',4.44,.09,4.6,.47,19,navy,true,'center')
  label(scope,9.1,.09,3.96,.25,11,navy,true,'right')
  label((cards[0]?.period||period)+'    ·    '+(p+1)+'/'+pages.length,9.1,.36,3.96,.22,10,grey,false,'right')
  for(const y of [.66,7.43]){box(0,y,4.5,.055,navy);box(4.5,y,2.4,.055,red);box(6.9,y,6.433,.055,'F09D27')}
  // Sections flow vertically. Extra space goes to the content, never to blank columns.
  const spare=Math.max(0,room-cards.reduce((n,c)=>n+height(c),0))
  const count=cards.reduce((n,c)=>n+c.items.length,0)
  const extra=Math.min(.48,spare/Math.max(1,count))
  let y=.86
  for(const c of cards){
   label(c.title,.34,y,11.08,.42,19,navy,true)
   label(c.badge,11.5,y,1.48,.42,18,c.color||blue,true,'right')
   label(c.summary,.35,y+.43,12.6,.29,12,grey)
   y+=.77
   if(c.headline){
    const d=c.headline
    const stats=[
     ['Hoàn thành',d.progress,d.done+'/'+d.total+' công việc'],
     ['Tiến độ',d.doing+' đang làm',d.pending+' chưa bắt đầu · '+d.overdue+' quá hạn'],
     ['Giám sát',(d.forms??'—')+' phiếu','Đạt '+d.rate+' · '+(d.warnings??'—')+' loại lỗi cảnh báo']
    ]
    stats.forEach(([title,value,caption],i)=>{
     const x=.36+i*4.24
     box(x,y,4.08,1.21,'EDF4FD')
     label(title,x+.14,y+.06,3.8,.25,13,navy,true)
     label(value,x+.14,y+.32,3.8,.44,21,i===0?'078362':blue,true)
     label(caption,x+.14,y+.81,3.8,.28,12,grey)
    })
    y+=1.38
   }
   if(c.plot){
    const {labels,values,name,type,threshold}=c.plot
    const unit=12.3/values.length
    const lo=Math.min(0,...values,threshold??0),hi=Math.max(0,...values,threshold??0)
    const Y=(v:number)=>6.40-4.05*(v-lo)/(hi-lo||1)
    const X=(i:number)=>.5+(i+.5)*unit
    label(c.note||name,.42,1.62,8.4,.43,c.note?11:14,blue,true)
    box(.5,Y(0),12.3,.012,'9DB0CA')
    values.forEach((v,i)=>{
     if(type==='bar'){
      if(v!==0)box(X(i)-unit*.32,Math.min(Y(0),Y(v)),unit*.64,Math.abs(Y(0)-Y(v)),'1566D9')
     }else{
      if(i)slide.addShape(ppt.ShapeType.line,{x:X(i-1),y:Math.min(Y(v),Y(values[i-1])),w:unit,h:Math.abs(Y(v)-Y(values[i-1])),flipV:Y(v)<Y(values[i-1]),line:{color:'1566D9',width:2}})
      box(X(i)-.035,Y(v)-.035,.07,.07,'1566D9')
     }
     label(v.toLocaleString('vi-VN'),X(i)-unit/2,Y(v)-(v<0?0:.26),unit,.24,11,navy,true,'center')
     label(labels[i],X(i)-unit/2,6.72,unit,.52,10,grey,false,'center')
    })
    if(threshold!=null){
     for(let i=0;i<61;i++)box(.5+.2*i,Y(threshold),.12,.02,'E18516')
     label('Định mức: '+threshold,9,1.65,3.7,.32,13,'BA5900',true,'right')
    }
    continue
   }
   if(c.mix?.length){
    let start=.36
    for(const m of c.mix){
     const width=12.6*(m.ratio||0)
     if(width>0)box(start,y,width,.09,m.color||blue)
     start+=width
    }
    label(c.mix.map(m=>m.label+'  '+m.detail.split(' · ')[0]).join('     /     '),.36,y+.10,12.6,.30,11,grey)
    y+=.48
   }
   for(const a of c.items){
    const h=rowHeight(a)+extra
    if(a.ratio!=null){
     label(a.label,.36,y,4.13,h-.04,14,'213855')
     const thickness=Math.min(.22,h*.33)
     const middle=y+(h-thickness)/2-.02
     box(4.62,middle,7.12,thickness,'E6ECF5')
     if(a.ratio>0)box(4.62,middle,7.12*Math.min(a.ratio,1),thickness,a.color||blue)
     label(a.detail,11.78,y,1.2,h-.04,14,a.color||blue,true,'right')
    }else{
     if(a.alert){box(.34,y,12.65,h-.035,'FFF3F1');box(.34,y,.035,h-.035,red)}
     else box(.36,y,12.6,.008,'DCE5F0')
     label(a.label,.47,y+.015,7.15,h-.065,13,'172F51',true)
     label(a.detail,7.8,y+.015,5.04,h-.065,12,a.alert?red:grey,false,'right')
    }
    y+=h
   }
   if(c.note){
    const h=noteHeight(c.note)
    box(.34,y,12.65,h,'EDF4FD')
    label('Kết luận',.46,y,1.12,h,12,blue,true)
    label(c.note,1.64,y+.02,11.20,h-.04,12,'233E61')
    y+=h
   }
   y+=.13
  }
 })
}
