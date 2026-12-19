'use client'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import {X} from 'lucide-react'
import {cn} from '@/lib/utils'
import {Button} from './button'
export const Dialog=DialogPrimitive.Root
export const DialogTitle=DialogPrimitive.Title
export const DialogDescription=DialogPrimitive.Description
export const DialogTrigger=DialogPrimitive.Trigger
export const DialogClose=DialogPrimitive.Close
export function DialogContent({children,className,...props}:React.ComponentProps<typeof DialogPrimitive.Content>){
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="ui-dimmer fixed inset-0 bg-slate-950/45 backdrop-blur-sm"/>
    <DialogPrimitive.Content {...props} className={cn('ui-dialog fixed rounded-2xl bg-white text-ink shadow-2xl',className)}>
      {children}
      <DialogClose asChild><Button variant="ghost" size="icon" className="absolute right-3 top-3" aria-label="Đóng cửa sổ"><X size={19}/></Button></DialogClose>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
}
