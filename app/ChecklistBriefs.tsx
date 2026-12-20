import type {ChecklistBrief} from '../lib/checklist-brief'
export default function ChecklistBriefs({items,open}:{items:ChecklistBrief[];open:(index:number)=>void}){
 return <section className="panel-card" id="brief-cards">
 <h2>Phân tích bảng kiểm giám sát · {items.length} mẫu</h2>
 <p>Tỷ lệ đạt tính trên tổng lượt tiêu chí đã chấm. Không áp dụng và chưa rõ kết quả được loại khỏi mẫu số.</p>
 {!items.length&&<p>Chưa có bảng kiểm trong kỳ và phạm vi đã chọn.</p>}
 {items.map((b,i)=><article key={i} style={{padding:'16px 0',borderTop:'1px solid #9bb9d9',breakInside:'avoid'}}>
 <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',justifyContent:'space-between'}}>
 <h3 style={{margin:0,flex:'1 1 260px'}}>{i+1}. {b.title}</h3>
 <button type="button" className="edit-btn" onClick={()=>open(i)}>Xem ma trận và ghi ý kiến</button></div>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(115px,1fr))',gap:7,margin:'10px 0'}}>
 {[['Số phiếu',b.forms],['Lượt áp dụng',b.total],['Đạt',b.pass],['Chưa đạt',b.errors],['Tỷ lệ đạt',b.rate],['Không áp dụng',b.na],['Chưa rõ',b.missing]].map(([k,v],j)=><div key={k} style={{borderRadius:8,padding:'8px 12px',background:'#eff6ff',color:'#1b466d'}}>{k}<strong style={{fontSize:19,display:'block',color:j===3&&b.errors?'#b43a23':'#114e92'}}>{v}</strong></div>)}
 </div>
 {b.total>0&&<div style={{height:7,background:'#db7650',borderRadius:10,overflow:'hidden'}}><div style={{height:7,background:'#098579',width:(100*b.pass/b.total)+'%'}}/></div>}
 <p><b>Kết luận</b> · {b.conclusion}</p>
 <p><b>Kiến nghị và hướng khắc phục</b> · {b.recommendation}</p>
 {b.opinion&&<p><b>Ý kiến đã lưu của tổ trưởng</b> · {b.opinion}</p>}
 {!!b.problems.length&&<details><summary>{b.problems.length} tiêu chí cần rà soát</summary>{b.problems.map(c=><p key={c.key}>{c.label} · {c.errors}/{c.total} lượt chưa đạt</p>)}</details>}
 </article>)}</section>
}
