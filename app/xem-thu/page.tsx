import {notFound} from 'next/navigation'
import Demo from './Demo'
export default function Example(){
 if(process.env.VERCEL_ENV!=='preview'&&process.env.KSNK_LOCAL_DEMO!=='1')notFound()
 return <Demo/>
}
