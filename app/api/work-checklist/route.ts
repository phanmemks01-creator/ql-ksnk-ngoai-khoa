import {actor,db} from '../../../lib/auth';
import {measured} from '../../../lib/cpu-budget';
export const dynamic='force-dynamic';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const response=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:Request){return measured(async()=>{
 try{
  const a=await actor();if(!a)return response({error:'Vui lòng đăng nhập lại.'},401);
  if(process.env.WORK_CHECKLIST_ENABLED==='0')return response({disabled:true,items:[],canEdit:false});
  const b=await req.json();
  if(!b||!uuid(b.thread)||!['list','add','edit','toggle','delete'].includes(b.op))return response({error:'Yêu cầu không hợp lệ.'},400);
  if(b.op!=='list'&&(req.headers.get('origin')!==new URL(req.url).origin||!uuid(b.id)))return response({error:'Yêu cầu không hợp lệ.'},403);
  if(['add','edit'].includes(b.op)&&(typeof b.group!=='string'||!b.group.trim()||b.group.length>180||typeof b.label!=='string'||!b.label.trim()||b.label.length>1000))return response({error:'Tên danh sách hoặc nội dung không hợp lệ.'},400);
  if(b.op==='toggle'&&typeof b.done!=='boolean')return response({error:'Trạng thái không hợp lệ.'},400);
  const {data,error}=await db().rpc('nk_work_checklist_action',{p_actor:a.id,p_thread:b.thread,p_op:b.op,p_item:b.op==='list'?null:b.id,p_group:['add','edit'].includes(b.op)?b.group.trim():null,p_label:['add','edit'].includes(b.op)?b.label.trim():null,p_done:b.op==='toggle'?b.done:null});
  if(error)throw error;
  if(data?.error)return response({error:data.error},data.status||400);
  return response(data);
 }catch(error){console.error('work-checklist',typeof error==='object'&&error&&'code'in error?error.code:'request');return response({error:'Checklist chưa kết nối được. Tác vụ vẫn có thể lưu bình thường.'},503);}
})}
