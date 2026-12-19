import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'ui-btn inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-white hover:bg-teal-800',
        outline: 'border border-solid border-line bg-white text-ink hover:bg-slate-50',
        ghost: 'bg-transparent text-muted hover:bg-slate-100 hover:text-ink',
      },
      size: { default: 'h-10 px-4', sm: 'h-9 px-3 text-xs', icon: 'size-9 p-0' }
    },
    defaultVariants: { variant: 'default', size: 'default' }
  }
)
type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean }
export const Button = React.forwardRef<HTMLButtonElement, Props>(
  ({asChild=false, variant, size, className, ...props}, ref) => {
    const Comp = asChild ? Slot : 'button'
    return <Comp type={asChild ? undefined : 'button'} ref={ref} className={cn(buttonVariants({variant,size}),className)} {...props}/>
  }
)
Button.displayName='Button'
