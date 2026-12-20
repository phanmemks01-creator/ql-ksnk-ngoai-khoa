'use client'
import {useSortable} from '@dnd-kit/sortable'
import {CSS} from '@dnd-kit/utilities'
import {GripVertical} from 'lucide-react'
export default function SortCard({index,wide,preview,children}:{index:number;wide:boolean;preview:boolean;children:React.ReactNode}){
 const {setNodeRef,attributes,listeners,transform,transition,isDragging}=useSortable({id:String(index),disabled:preview})
 return <article ref={setNodeRef} style={{gridColumn:wide?'1/-1':undefined,transform:CSS.Transform.toString(transform),transition,position:'relative',zIndex:isDragging?2:undefined}}>
 {!preview&&<button style={{touchAction:'none',cursor:'grab'}} {...attributes} {...listeners} aria-label={'Di chuyển biểu đồ '+(index+1)}><GripVertical size={16}/> Kéo để sắp xếp</button>}{children}</article>
}
