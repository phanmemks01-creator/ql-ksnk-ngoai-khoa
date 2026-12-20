import type {Finding} from '../lib/report-actions'
import {ClipboardCheck,ArrowDownRight} from 'lucide-react'
export function Conclusion({item:f}:{item:Finding}){
 return <section className="ks-action" data-state={f.state}>
 <div className="ks-line"><strong><ClipboardCheck size={18}/> Kết luận &amp; phân tích</strong><span>{f.state}</span></div>
 <div className="ks-pair"><div><b>{f.result}</b><p>{f.analysis}</p></div><div><b>Hướng khắc phục đề xuất</b><p>{f.action}</p></div></div>
 <dl>{[['Đầu mối đề xuất',f.owner],['Mốc kiểm tra',f.when],['Minh chứng cần có',f.proof]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
 </section>
}
export function Decisions({items}:{items:Finding[]}){
 if(!items.length)return null
 const review=items.filter(x=>x.state==='Rà soát'),missing=items.filter(x=>x.state==='Chưa đánh giá')
 const list=[...review,...missing,...items.filter(x=>x.state==='Theo dõi')]
 return <section className="ks-register">
 <div className="ks-line"><strong>Kết luận giao ban</strong><span>{items.length} mục đã chọn</span></div>
 <p>{review.length} mục cần rà soát · {missing.length} mục chưa đánh giá · {items.length-review.length-missing.length} mục tiếp tục theo dõi</p>
 <details open={review.length>0}><summary>Danh sách đề xuất khắc phục và theo dõi</summary>
 {list.map(f=><button type="button" key={f.id} data-state={f.state} onClick={()=>document.querySelector('[data-report-region="'+f.id+'"] .ks-action')?.scrollIntoView({block:'center'})}><b>{f.title}</b><span>{f.action}</span><small>{f.when}</small><ArrowDownRight size={17}/></button>)}</details>
 <small>Đề xuất dựa trên dữ liệu đã lọc. Khi giao ban, xác nhận người nhận việc, hạn xử lý và minh chứng tái kiểm. Hệ thống không tự giao việc.</small>
 </section>
}
