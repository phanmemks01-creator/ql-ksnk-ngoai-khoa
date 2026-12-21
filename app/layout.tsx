import '@fontsource-variable/inter'
import './globals.css'
import './report-responsive.css'
import './task.css'
import './workspace.css'
import './reports.css'
import './ngoai.css'
import './modules.css'
import './hub.css'
import './studio-light.css'
import './enterprise.css'
import type { Metadata, Viewport } from 'next'

export const viewport: Viewport={width:'device-width',initialScale:1,userScalable:true,themeColor:'#155cc0'}
export const metadata: Metadata={title:'KSNK 115 · Bệnh viện Ngoại khoa 115 Nghệ An',description:'Điều hành công việc và báo cáo Kiểm soát nhiễm khuẩn'}
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="vi"><body>{children}</body></html>}
