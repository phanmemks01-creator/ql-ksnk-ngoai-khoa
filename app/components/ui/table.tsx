import * as React from 'react'
import {cn} from '@/lib/utils'
export function Table({className,...props}:React.ComponentProps<'table'>){
 return <div className="table-wrap relative w-full overflow-x-auto"><table data-slot="table" className={cn('w-full caption-bottom text-sm',className)} {...props}/></div>
}
export function TableHead({className,...props}:React.ComponentProps<'th'>){
 return <th scope="col" data-slot="table-head" className={cn('text-left font-semibold align-middle',className)} {...props}/>
}
export function TableCell({className,...props}:React.ComponentProps<'td'>){
 return <td data-slot="table-cell" className={cn('align-middle',className)} {...props}/>
}
