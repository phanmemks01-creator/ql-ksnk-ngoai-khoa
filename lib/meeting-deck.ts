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
export function pagesOf(cards:Card[]){
 const list:Card[]=[]
 for(const c of cards){
  const notes=split(c.note.replace(/\s+/g,' '),180)
  const n=Math.max(notes.length,Math.ceil(c.items.length/8))
  for(let i=0;i<n;i++)list.push({...c,title:c.title+(n>1?' · '+(i+1)+'/'+n:''),items:c.items.slice(i*8,i*8+8),note:notes[i]||''})
 }
 const pages:Card[][]=[]
 for(let i=0;i<list.length;i+=3)pages.push(list.slice(i,i+3))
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
  label(period+'    ·    '+(p+1)+'/'+pages.length,9.1,.36,3.96,.22,10,grey,false,'right')
  for(const y of [.66,7.43]){box(0,y,4.5,.055,navy);box(4.5,y,2.4,.055,red);box(6.9,y,6.433,.055,'F09D27')}
  const w=(13.333-.44-.14*(cards.length-1))/cards.length
  cards.forEach((c,i)=>{
   const x=.22+i*(w+.14),l=x+.12
   box(x,.88,w,6.36,'CFDCEE');box(x+.01,.89,w-.02,6.34,white)
   box(x,.88,w,.58,blue)
   label(c.title,l,.9,w-1.13,.53,13,white,true)
   box(x+w-.94,1,.84,.34,c.color||'185084')
   label(c.badge,x+w-.94,1,.84,.34,12,white,true,'center')
   label(c.summary,l,1.51,w-.24,.48,10,grey)
   let y=2.04
   if(c.mix?.length){
    let start=l
    for(const item of c.mix){const size=(w-.24)*(item.ratio||0);if(size>0)box(start,y,size,.10,item.color||blue);start+=size}
    label(c.mix.map(m=>m.label+' '+m.detail.split(' · ')[0]).join('   /   '),l,y+.12,w-.24,.35,9,grey)
    y+=.50
   }
   const weights=c.items.map(a=>a.ratio!=null?1:a.alert?1.75:1.65)
   const unit=Math.min(.82,(6.06-y)/Math.max(1,weights.reduce((a,b)=>a+b,0)))
   c.items.forEach((a,j)=>{
    const h=weights[j]*unit
    if(a.ratio!=null){
     label(a.label,l,y,w-1.04,h*.64,11,'203451')
     label(a.detail,x+w-.92,y,.8,h*.64,11,a.color,true,'right')
     box(l,y+h*.7,w-.26,.064,'E5EAF2')
     if(a.ratio>0)box(l,y+h*.7,(w-.26)*a.ratio,.064,a.color||blue)
    }else{
     box(x+.08,y,w-.16,h-.05,a.alert?'FFF3F2':'F3F7FC')
     box(x+.08,y,.025,h-.05,a.alert?red:'83A9D8')
     label(a.label,l+.06,y+.01,w-.36,h*.58,11,'172F51',true)
     label(a.detail,l+.06,y+h*.59,w-.36,h*.36,10,a.alert?red:grey)
    }
    y+=h
   })
   if(c.note){
    box(x+.08,6.14,w-.16,1.01,'EAF2FD')
    label('KẾT LUẬN',l+.04,6.17,w-.32,.19,9,blue,true)
    label(c.note,l+.04,6.38,w-.32,.73,10,'203451')
   }
  })
 })
}
