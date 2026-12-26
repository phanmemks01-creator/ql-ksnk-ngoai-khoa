// Calendar days in yyyy-mm-dd, independent of the server timezone.
export function nextWindow(from:string,to:string){
 const a=Date.parse(from), b=Date.parse(to), day=86400000
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)throw new Error('Kỳ báo cáo không hợp lệ')
 const iso=(n:number)=>new Date(n).toISOString().slice(0,10)
 const start=new Date(a), month=start.getUTCMonth(), year=start.getUTCFullYear()
 const offset=(n:number)=>Date.UTC(year,month+n,1)
 for(const [months,label] of [[12,'năm'],[6,'6 tháng'],[3,'quý'],[1,'tháng']] as const){
  if(a===offset(0)&&month%months===0&&b+day===offset(months))
   return {from:iso(b+day),to:iso(offset(months*2)-day),label:'Kế hoạch '+label+' tiếp theo'}
 }
 return {from:iso(b+day),to:iso(b+day+b-a),label:b-a===6*day&&start.getUTCDay()===1?'Kế hoạch tuần tiếp theo':'Kế hoạch kỳ tiếp theo'}
}
