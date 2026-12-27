import type {Card,Item} from './meeting-cards'
import type Pptx from 'pptxgenjs'

function wrap(text:string,n:number){
 const parts:string[]=[]
 for(let line of text.split(/\r?\n/)){
  while(line.length>n){
   const space=line.lastIndexOf(' ',n)
   const cut=space>n/2?space:n
   parts.push(line.slice(0,cut))
   line=line.slice(cut).trimStart()
  }
  parts.push(line)
 }
 return parts
}
export function pagesOf(cards:Card[],columns=2){
 const pages:Card[][]=[]
 let pending:Card[]=[]
 const flush=()=>{if(pending.length)pages.push(pending);pending=[]}
 for(const source of cards){
  const c={...source}
  if(c.image){
   flush()
   const fit=c.note.length<90 && !c.items.length
   pages.push([{...c,summary:c.image.caption||c.summary,items:[],note:fit?c.note:''}])
   if(fit)continue
   delete c.image
  }
  const wide=columns===1||c.items.length>5||c.note.length>135||c.items.some(i=>i.label.length+i.detail.length>70)||c.id==='kpi'
  const n=wide?96:columns===3?28:44
  const rows:Item[]=[]
  for(const item of c.items){
   const a=wrap(item.label,Math.floor(n*.53)),b=wrap(item.detail,Math.floor(n*.43))
   for(let j=0;j<Math.max(a.length,b.length);j++)rows.push({...item,label:a[j]||'',detail:b[j]||'',ratio:j?undefined:item.ratio})
  }
  const notes=c.note?wrap(c.note,n):[]
  const chunks:Card[]=[]
  let i=0,j=0
  do{
   const items=rows.slice(i,i+10)
   i+=items.length
   const lines=notes.slice(j,j+Math.max(0,Math.floor((10-items.length)*1.6)-1))
   j+=lines.length
   chunks.push({...c,items,note:lines.join('\n')})
  }while(i<rows.length||j<notes.length)
  if(wide||chunks.length>1){
   flush()
   chunks.forEach((part,k)=>pages.push([{...part,title:part.title+(chunks.length>1?' · '+(k+1)+'/'+chunks.length:'')}]))
  }else{
   pending.push(chunks[0])
   if(pending.length>=columns)flush()
  }
 }
 flush()
 return pages
}
export type Piece={x:number;y:number;w:number;h:number;src?:string;bg?:string;text?:string;size?:number;color?:string;bold?:boolean}
export function layout(cards:Card[],scope:string,period:string,count:string){
 const out:Piece[]=[]
 function box(x:number,y:number,w:number,h:number,bg:string){out.push({x,y,w,h,bg})}
 function label(text:string,x:number,y:number,w:number,h:number,size=14,color='16355A',bold=false){
  out.push({text,x,y,w,h,size,color,bold})
 }
 box(0,0,960,42,'102E55')
 label('KSNK 115   /   GIAO BAN',16,5,240,31,16,'FFFFFF',true)
 label(scope,266,5,340,31,13,'FFFFFF')
 label(period+'   •   '+count,615,5,335,31,12,'FFFFFF')
 const w=(960-12*(cards.length+1))/cards.length
 cards.forEach((c,k)=>{
  const x=12+k*(w+12),s=cards.length===1?15:12
  box(x,52,w,36,'235AA4')
  label(c.title+'   ·   '+c.badge,x+8,53,w-16,34,s,'FFFFFF',true)
  label(c.summary,x+6,89,w-12,42,s-1,'476482')
  if(c.image){
   const h=Math.min(c.note?321:380,w/c.image.aspect)
   out.push({x:x+(w-h*c.image.aspect)/2,y:132,w:h*c.image.aspect,h,src:c.image.src})
   if(c.note)label(c.note,x+5,460,w-10,62,14)
   return
  }
  const step=Math.min(46,(392-(c.note?24+22*c.note.split('\n').length:0))/Math.max(1,c.items.length))
  let y=132
  c.items.forEach((r,i)=>{
   box(x,y,w,step-2,i%2?'F2F6FC':'E8F0FB')
   if(r.ratio!=null&&r.ratio>0)box(x,y+step-7,w*Math.min(1,r.ratio),4,r.color||'2767CB')
   label(r.label,x+6,y,w*.54-9,step-6,s,r.alert?'B32B25':'16355A',true)
   label(r.detail,x+w*.54,y,w*.46-6,step-6,s,r.alert?'B32B25':'23466F')
   y+=step
  })
  if(c.note){
   label('KẾT LUẬN VÀ KIẾN NGHỊ',x+4,y,w-8,22,11,'1656A4',true)
   c.note.split('\n').forEach((line,i)=>label(line,x+4,y+23+i*22,w-8,22,s))
  }
 })
 return out
}
export function drawDeck(ppt:Pptx,pages:Card[][],scope:string,period:string){
 ppt.layout='LAYOUT_WIDE'
 pages.forEach((cards,i)=>{
  const slide=ppt.addSlide()
  for(const p of layout(cards,scope,period,(i+1)+'/'+pages.length)){
   const pos={x:p.x/72,y:p.y/72,w:p.w/72,h:p.h/72}
   if(p.src)slide.addImage({...pos,data:p.src})
   else if(p.bg)slide.addShape(ppt.ShapeType.rect,{...pos,fill:{color:p.bg},line:{transparency:100}})
   else slide.addText(p.text||'',{...pos,fontFace:'Arial',fontSize:p.size,color:p.color,bold:p.bold,fit:'shrink',margin:0,valign:'middle',paraSpaceAfter:0})
  }
 })
}
