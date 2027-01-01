'use client';
import {Controls,FormSettings,Graph,Monitor} from './Monitor115'
import {initial as defaultMonitor,summarize,groups as monitorGroups,areaChoice,chartData,metrics,perForm,value as pointValue,type Choice} from '../lib/monitor115'
import WorkChecklist from './WorkChecklist';
import {collectWorkChecklistDraft,type WorkChecklistItem} from '../lib/work-checklist-draft';
import {listEvidence} from '../lib/evidence-list';
import {menuOverlay} from '../lib/navigation'
import {CpuSettings} from './CpuNotice'
import {finding,type Topic} from '../lib/report-actions'
import {Board,Note,CompactExport,StylePicker} from './components/briefing/Meeting'
import {makeCards,displayCard,type Layout,type Card} from '../lib/meeting-cards'
import {snapshot} from '../lib/meeting-snapshot'
import {Metrics} from './components/briefing/Metrics'
import {performanceCards} from '../lib/meeting-performance'
import {Plots,ViewBar,type Series,type View} from './components/briefing/Briefing'
import {readPressure,backgroundDelay} from '../lib/load-policy';

import dynamic from 'next/dynamic'
import './work-summary.css'
import {isWorkEnded} from '../lib/work-warning-policy'
const CalendarGrid=dynamic(()=>import('./WorkCalendar'),{ssr:false})
type TaskLayout='list'|'board'|'Kanban'|'Lịch'|'Tiến độ'
function TaskDisplay({rows,layout,edit}:{rows:AnyRecord[];layout:TaskLayout;edit:(r:AnyRecord)=>void}){
 const now=new Date(Date.now()+25200000).toISOString().slice(0,10)
 const dated=rows.filter(r=>r.endDate)
 const start=dated.some(r=>r.endDate.slice(0,7)===now.slice(0,7))?now:dated[0]?.endDate||now
 if(layout==='Lịch')return <div className="nk-hub hub-panel"><CalendarGrid start={start} events={dated.map((r,i)=>({date:r.endDate,title:r.title,id:String(i)}))} open={id=>edit(dated[Number(id)])}/>{rows.filter(r=>!r.endDate).map(r=><button key={r.row_no} onClick={()=>edit(r)}>Chưa có hạn · {r.title}</button>)}</div>
 const columns=[...new Set(rows.map(r=>r.status||'Chưa ghi'))]
 return <div className="nk-hub hub-panel"><div className={layout==='Kanban'?'hub-board':''}>{columns.map(g=>{
 const list=rows.filter(r=>(r.status||'Chưa ghi')===g)
 return <div key={g}><h3>{g} · {list.length}/{rows.length}</h3><progress value={list.length} max={rows.length}/>
 {list.map(r=><button className="hub-row" key={r.row_no} onClick={()=>edit(r)}><b>{r.title}</b><span>{r.assignee}</span><span>{r.endDate||'Chưa đặt hạn'}</span></button>)}</div>})}</div></div>
}
const Overview=dynamic(()=>import('./Overview'),{ssr:false})
const Studio=dynamic(()=>import('./Studio'),{ssr:false})
import type {ThemeKey} from '../lib/slide-design';
import {Navigation,titles} from './components/Navigation';
import {Table,TableHead,TableCell} from './components/ui/table';
import {Button} from './components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle,DialogTrigger} from './components/ui/dialog';
import {ReportOverview,ReportIndex,ReportFilters,displayPeriod} from './components/ReportWorkspace';
import {SlidersHorizontal,CalendarDays,LayoutList,Columns3,Presentation} from 'lucide-react';
import {departmentProgress} from '../lib/briefing-progress';
import {STAFF_POSITIONS,STAFF_EMPLOYMENT_STATUSES,staffPosition,staffEmploymentStatus} from '../lib/staff-roles';

import {FormEvent,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {employeeCompleted,hasManagerEvaluation,evaluationCompletesTask,TASK_EVALUATION_WARNING} from '../lib/task-evaluation';
import {evidenceUrl} from '../lib/evidence-url';
import ApprovalPanel from './ApprovalPanel';
import Operations from './Operations'
import {dayVN} from '../lib/operations'
import {checklistBriefs} from '../lib/checklist-brief'
import ScreenReportExport from './ScreenReportExport';
import BriefingExport from './BriefingExport';
import MenuSettings from './MenuSettings';
import {DynamicSettings,DynamicPanel} from './DynamicReports';
import {reportScopeKey,packetForPeriod} from '../lib/report-period-isolation';

import {GeneralSettings} from './PasswordSettings';
import {defaultMenu,normalizeMenu,type MenuItem} from '../lib/menu';
import MatrixExplorer from './MatrixExplorer';
import MatrixSettings from './MatrixSettings';
import ScopedMatrix from './ScopedMatrix';
import ReportTemplates from './ReportTemplates';
import PasswordSettings from './PasswordSettings';
import TeamRecords from './TeamRecords';
import {teamRecords,TeamModule} from '../lib/team-records';
import WorkBoard,{WorkAgenda,HomeWorkInbox,WorkArea,WorkMessage,useWorkFeed} from './WorkBoard';
import TaskDeadlineBoard from './TaskDeadlineBoard';

type MainModule='staff'|'tasks'|'reminders'|'violations'|'checklists'|'plans'|'reports'|'kpi'|'alerts'|'settings';
type FormModule=MainModule|'reminders'|'issues'|'violationError'|'checklistForm'|'checklistCriterion'|'feedback'|'rule'|'taskApproval';
type AnyRecord=Record<string,any>;
function recordArray(value:any):AnyRecord[]{return Array.isArray(value)?value.filter(item=>item&&typeof item==='object') as AnyRecord[]:[];}

const BASE_DEPARTMENTS:string[]=[];
const MODULES:Array<{key:MainModule;label:string;number:string}>=([
 ['tasks','GIAO VIỆC','1'],['reminders','NHẮC VIỆC & GHI CHÚ','1B'],['violations','LỖI ĐỘT XUẤT / VI PHẠM','2'],
 ['plans','KẾ HOẠCH TUẦN / THÁNG','3'],['checklists','BẢNG KIỂM GIÁM SÁT','4'],['reports','BÁO CÁO TỔNG HỢP MỚI','5'],
 ['alerts','CẢNH BÁO & LỊCH CÔNG VIỆC','7'],['kpi','KPI 100 ĐIỂM','8'],['settings','CÀI ĐẶT','9']
] as Array<[MainModule,string,string]>).map(([key,label,number])=>({key,label,number}));
const STAFF_MODULE={key:'staff' as MainModule,label:'NHÂN SỰ & HỢP ĐỒNG',number:'6'};
const MODULE_LABELS:Record<string,string>={...Object.fromEntries(MODULES.map(x=>[x.key,x.label])),staff:STAFF_MODULE.label};
MODULE_LABELS.kpi='8. KPI 100 ĐIỂM';

const REPORT_SECTIONS=[
 {id:'overview',label:'1. Chỉ số tổng quan'},
 {id:'tasks',label:'2. Kết quả thực hiện công việc'},
 {id:'incidents',label:'3. Nhật ký sự cố'},
 {id:'issues',label:'4. Tồn tại khác và kiến nghị'},
 {id:'weekly',label:'5. Kế hoạch tuần của bộ phận'},
 {id:'monthly',label:'6. Kế hoạch tháng của bộ phận'},
 {id:'checklists',label:'7. Kết quả bảng kiểm giám sát'},
 {id:'routine',label:'8. Phân tích lỗi thường quy'},
 {id:'sudden',label:'9. Lỗi đột xuất và vi phạm'},
 {id:'matrix',label:'10. Ma trận theo từng phiếu giám sát'},
 {id:'kpi',label:'11. KPI nhân viên'},
 {id:'next-week',label:'12. Kế hoạch kỳ tiếp theo'}
];
const REPORT_SECTION_IDS=REPORT_SECTIONS.map(x=>x.id);
const TASK_WORK_TYPE_OPTIONS=[
 {key:'priority',label:'CV TRỌNG ĐIỂM & ĐỘT XUẤT'},
 {key:'long-term',label:'CV DÀI HẠN & KHÁC'}
] as const;
const REPORT_GROUP_SECTIONS={tasks:TASK_WORK_TYPE_OPTIONS,'next-week':TASK_WORK_TYPE_OPTIONS};
const REPORT_SUBSECTION_IDS=Object.entries(REPORT_GROUP_SECTIONS).flatMap(([section,options])=>options.map(option=>`${section}:${option.key}`));
const REPORT_SELECTABLE_IDS=[...REPORT_SECTION_IDS.filter(id=>!Object.keys(REPORT_GROUP_SECTIONS).includes(id)),...REPORT_SUBSECTION_IDS];
const REPORT_DEFAULT_SECTION_IDS=REPORT_SELECTABLE_IDS;

function monthBounds(){const d=new Date();const from=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;const last=new Date(d.getFullYear(),d.getMonth()+1,0);return {from,to:`${last.getFullYear()}-${String(last.getMonth()+1).padStart(2,'0')}-${String(last.getDate()).padStart(2,'0')}`};}
const PLAN_WEEKDAYS=[{value:'1',label:'Thứ 2'},{value:'2',label:'Thứ 3'},{value:'3',label:'Thứ 4'},{value:'4',label:'Thứ 5'},{value:'5',label:'Thứ 6'},{value:'6',label:'Thứ 7'},{value:'7',label:'Chủ nhật'}];
function localYmd(value:Date){return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;}
function planWeekdayValue(value:any){const raw=text(value).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(raw))return '';const date=new Date(`${raw}T00:00:00`);if(Number.isNaN(date.getTime()))return '';return String(date.getDay()===0?7:date.getDay());}
function planWeekdayLabel(value:any){const found=PLAN_WEEKDAYS.find(item=>item.value===planWeekdayValue(value));return found?.label||'';}
function planDateForWeekday(anchor:any,weekday:any){const raw=text(anchor).slice(0,10);const date=/^\d{4}-\d{2}-\d{2}$/.test(raw)?new Date(`${raw}T00:00:00`):new Date();const target=Number(weekday)||Number(planWeekdayValue(localYmd(date)))||1;const current=Number(planWeekdayValue(localYmd(date)))||1;date.setDate(date.getDate()+target-current);return localYmd(date);}
function planDefaultDates(type:any,anchor:any){const normalized=normalize(type);const raw=text(anchor).slice(0,10);const date=/^\d{4}-\d{2}-\d{2}$/.test(raw)?new Date(`${raw}T00:00:00`):new Date();if(normalized.includes('thang')){const first=new Date(date.getFullYear(),date.getMonth(),1);const last=new Date(date.getFullYear(),date.getMonth()+1,0);return {from:localYmd(first),to:localYmd(last)};}const selected=planDateForWeekday(localYmd(date),planWeekdayValue(localYmd(date)));return {from:selected,to:selected};}
function text(value:any){if(value==null)return '';if(typeof value==='string'||typeof value==='number'||typeof value==='boolean')return String(value);try{return JSON.stringify(value)}catch{return '[Dữ liệu]';}}
function formatDate(value:any){const raw=text(value);return raw?raw.slice(0,10).replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$3/$2/$1'):'—';}
function normalize(value:any){return text(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');}
function taskWorkType(value:any){const normalized=normalize(value);return normalized.includes('trong diem')||normalized.includes('dot xuat')?TASK_WORK_TYPE_OPTIONS[0].label:TASK_WORK_TYPE_OPTIONS[1].label;}
function taskWorkTypeKey(value:any){return taskWorkType(value)===TASK_WORK_TYPE_OPTIONS[0].label?'priority':'long-term';}
function selectedTaskWorkType(value:any){const normalized=normalize(value);return TASK_WORK_TYPE_OPTIONS.find(option=>normalize(option.label)===normalized)?.label||'';}
function reportGroupOptions(sectionId:string){return (REPORT_GROUP_SECTIONS as Record<string,readonly {key:string;label:string}[]>)[sectionId]||[];}
function statusClass(value:any){const v=normalize(value);if(v.includes('hoan thanh')||v.includes('da khac phuc')||v.includes('da xong')||v==='dong')return 'ok';if(v.includes('qua han')||v.includes('khong dat')||v.includes('kem'))return 'danger';if(v.includes('dang')||v.includes('cho')||v.includes('chua'))return 'warn';return 'neutral';}
function alertVisualClass(alert:AnyRecord){const kind=normalize(alert?.kind);const level=normalize(alert?.level);const notificationType=normalize(alert?.notificationType);if(kind.includes('cong viec moi giao')||notificationType==='new_task'||notificationType==='new task')return 'new-task';if(kind.includes('cong viec hom nay')||level==='hom nay')return 'today-task';if(kind==='nghi phep')return 'leave-plan-alert';return statusClass(alert?.level);}
function isViolationAlert(alert:AnyRecord){return normalize(alert?.kind)==='vi pham chua xu ly';}
function actionable(x:AnyRecord,hidden:string[]){
 if(isViolationAlert(x)||hidden.includes(alertKey(x)))return false
 if(x.kind==='PHÊ DUYỆT')return !['da phe duyet','tu choi','yeu cau bo sung'].includes(normalize(x.approvalStatus))
 if(x.kind==='PHẢN HỒI')return !text(x.employeeFeedback)
 if(x.kind==='Ý KIẾN QUẢN LÝ'&&x.isRead)return false
 return !['tasks','plans','reminders','issues'].includes(x.target)||!isWorkEnded(String(x.status||''))
}
function alertKey(alert:AnyRecord){if(text(alert?.alertKey))return text(alert.alertKey);const identity=text(alert?.row_no??alert?.id??alert?.taskId??alert?.title??JSON.stringify(alert));const daily=normalize(alert?.kind).includes('nhac viec hang ngay')||normalize(alert?.notificationType)==='daily_reminder';return [text(alert?.target),text(alert?.kind),identity,text(alert?.notificationType),daily?formatDate(alert?.date):''].join('|');}
function enabledFlag(value:any){if(typeof value==='boolean')return value;return ['true','1','yes','on','bat','bật','co','có'].includes(normalize(value));}
function isWaitingManager(value:any){return ['cho phe duyet','cho quan ly phan hoi','cho quan ly phe duyet'].includes(normalize(value));}
function approvalLabel(value:any){const v=normalize(value);if(isWaitingManager(value))return 'CHỜ PHÊ DUYỆT';if(v==='chua xin y kien'||v==='chua yeu cau')return 'CHƯA YÊU CẦU';return text(value);}
function approvalHistory(value:any):AnyRecord[]{if(Array.isArray(value))return value;const raw=text(value);if(!raw)return [];try{const parsed=JSON.parse(raw);return Array.isArray(parsed)?parsed:[]}catch{return []}}
function approvalActionForAlert(alert:AnyRecord){const kind=normalize(alert?.kind);const notificationType=normalize(alert?.notificationType);if(alert?.target!=='tasks')return '';if(isWaitingManager(alert?.approvalStatus)||kind.includes('phe duyet')||kind.includes('xin y kien')||notificationType==='employee_feedback'||kind.includes('nhan vien da phan hoi'))return 'review';if(kind.includes('phan hoi')||normalize(alert?.approvalStatus).includes('yeu cau bo sung')||normalize(alert?.approvalStatus).includes('tu choi'))return 'feedback';return '';}
function paramsFor(module:MainModule,filters:AnyRecord){const p=new URLSearchParams({module});['from','to','department','person','manager','title','priority','workType','status','approvalStatus','alertLevel','readStatus','formCode','type'].forEach(k=>{if(filters[k])p.set(k,filters[k]);});['assignees','statuses','reportSection'].forEach(k=>{if(Array.isArray(filters[k]))p.set(k,JSON.stringify(filters[k]));});return p.toString();}
function Badge({value}:{value:any}){return <span className={'status-badge '+statusClass(value)}>{text(value)||'—'}</span>;}
function ApprovalSteps({status,action,compact=false}:{status?:any;action?:string;compact?:boolean}){
 const requestFlow=action==='request';const waitingManager=!requestFlow&&(action==='review'||isWaitingManager(status));const waitingEmployee=!requestFlow&&(action==='feedback'||['da phe duyet','yeu cau bo sung','tu choi'].includes(normalize(status)));
 const steps=waitingManager?['Mở “Chi tiết giao việc” và đọc toàn bộ nội dung, thời hạn, ghi chú cùng minh chứng.','Kiểm tra kết quả thực hiện và tài liệu/ảnh minh chứng trước khi quyết định.','Chọn “Đánh giá quản lý hiện tại”, chọn kết quả phê duyệt và nhập ý kiến quản lý.','Bấm “Lưu đánh giá & phê duyệt”; nếu chưa đủ thì chọn “Yêu cầu bổ sung” để chuyển lại cho nhân viên.']:waitingEmployee?['Mở chi tiết để đọc đánh giá và ý kiến quản lý mới nhất.','Thực hiện bổ sung hoặc giải trình theo yêu cầu; cập nhật ghi chú và minh chứng nếu cần.','Bấm “Gửi phản hồi” để hoàn tất vòng phản hồi và chuyển lại cho quản lý.']:['Chọn đúng người quản lý theo cột Chức vụ.','Nhập rõ nội dung cần xem xét, kết quả và minh chứng liên quan.','Bấm “Gửi xin phê duyệt”; hệ thống sẽ tạo cảnh báo cho quản lý đã chọn.'];
 return <div className={`approval-steps${compact?' compact':''}`}><strong>QUY TRÌNH THỰC HIỆN</strong><ol>{steps.map((step,index)=><li key={index}>{step}</li>)}</ol></div>;
}

function SmartMulti({options,value,onChange,placeholder}:{options:string[];value:string[];onChange:(values:string[])=>void;placeholder:string}){
 const[open,setOpen]=useState(false);const[query,setQuery]=useState('');const filtered=options.filter(x=>!query||normalize(x).includes(normalize(query)));
 return <div className="smart-picker"><button type="button" className="smart-picker-toggle" onClick={()=>setOpen(x=>!x)}>{value.length?`${value.length} đã chọn`:placeholder}<span>⌄</span></button>{open&&<div className="smart-picker-menu"><input placeholder="Gõ để lọc..." value={query} onChange={e=>setQuery(e.target.value)}/><div className="smart-picker-options">{filtered.map(option=><label key={option}><input type="checkbox" checked={value.includes(option)} onChange={e=>onChange(e.target.checked?[...value,option]:value.filter(x=>x!==option))}/><span>{option}</span></label>)}</div><button type="button" className="smart-picker-clear" onClick={()=>onChange([])}>Xóa lựa chọn</button></div>}</div>;
}

function ReportSectionPicker({value,onChange}:{value:string[];onChange:(values:string[])=>void}){const groupIds=Object.keys(REPORT_GROUP_SECTIONS);const isGroup=(id:string)=>groupIds.includes(id);const childIds=(id:string)=>reportGroupOptions(id).map(option=>`${id}:${option.key}`);const sectionChecked=(id:string)=>{const children=childIds(id);return isGroup(id)?value.includes(id)||children.every(child=>value.includes(child)):value.includes(id)};const visibleCount=REPORT_SECTIONS.reduce((count,section)=>{const children=childIds(section.id);return count+(children.length?(sectionChecked(section.id)?children.length:children.filter(child=>value.includes(child)).length):value.includes(section.id)?1:0)},0);const allSelected=visibleCount===REPORT_SELECTABLE_IDS.length;const toggleSection=(id:string,checked:boolean)=>{const children=childIds(id);const without=value.filter(item=>item!==id&&!children.includes(item));onChange(checked?[...without,...children]:without)};const toggleChild=(id:string,key:string,checked:boolean)=>{const children=childIds(id);const selected=new Set(value.includes(id)?children:value.filter(item=>children.includes(item)));if(checked)selected.add(`${id}:${key}`);else selected.delete(`${id}:${key}`);onChange([...value.filter(item=>item!==id&&!children.includes(item)),...selected])};return <fieldset className="report-section-picker"><legend>Nội dung hiển thị</legend><div className="report-section-options">{REPORT_SECTIONS.map(section=>{const children=reportGroupOptions(section.id);return <div className={children.length?'report-section-group':'report-section-option'} key={section.id}><label><input type="checkbox" checked={sectionChecked(section.id)} onChange={e=>children.length?toggleSection(section.id,e.target.checked):onChange(e.target.checked?[...new Set([...value,section.id])]:value.filter(item=>item!==section.id))}/><span>{section.label}</span></label>{children.length>0&&<div className="report-section-children">{children.map(option=>{const childId=`${section.id}:${option.key}`;return <label key={childId}><input type="checkbox" checked={value.includes(section.id)||value.includes(childId)} onChange={e=>toggleChild(section.id,option.key,e.target.checked)}/><span>{option.label}</span></label>})}</div>}</div>})}</div><div className="report-section-actions"><button type="button" onClick={()=>onChange(allSelected?[]:REPORT_SELECTABLE_IDS)}>{allSelected?'BỎ CHỌN TẤT CẢ':'CHỌN TẤT CẢ'}</button><small>{visibleCount}/{REPORT_SELECTABLE_IDS.length} lựa chọn</small></div></fieldset>}
function SmartStaffPicker({staff,value,onChange,department='',placeholder='Gõ tên để lọc',showPosition=false}:{staff:AnyRecord[];value:any;onChange:(value:string)=>void;department?:string;placeholder?:string;showPosition?:boolean}){
 const[open,setOpen]=useState(false);const[query,setQuery]=useState('');const selected=text(value);const selectedStaff=staff.find(x=>sameValue(x.name,selected));const display=showPosition&&selectedStaff?[selectedStaff.name,selectedStaff.position].filter(Boolean).join(' · '):selected;const options=staff.filter(x=>!department||normalize(x.department)===normalize(department)||normalize(x.name)===normalize(selected));const filtered=options.filter(x=>!query||normalize(x.id).includes(normalize(query))||normalize(x.name).includes(normalize(query))||normalize(x.department).includes(normalize(query))||normalize(x.position).includes(normalize(query)));
 return <div className="smart-staff-picker"><input value={open?query:display} placeholder={placeholder} autoComplete="off" onFocus={()=>{setOpen(true);setQuery('')}} onChange={e=>{onChange('');setOpen(true);setQuery(e.target.value)}} onBlur={()=>setTimeout(()=>setOpen(false),150)}/>{open&&<div className="smart-staff-menu">{filtered.length?filtered.map(x=><button type="button" key={x.id||x.name} onMouseDown={e=>e.preventDefault()} onClick={()=>{onChange(x.name);setQuery('');setOpen(false)}}><b>{x.name}</b><small>{[x.id,x.department,x.position||'Chưa có Chức vụ'].filter(Boolean).join(' · ')}</small></button>):<div className="smart-staff-empty">Không tìm thấy nhân sự phù hợp.</div>}</div>}</div>;
}

function SmartOptionPicker({options,value,onChange,placeholder='Gõ để lọc → chọn'}:{options:string[];value:any;onChange:(value:string)=>void;placeholder?:string}){
 const[open,setOpen]=useState(false);const[query,setQuery]=useState('');const selected=text(value);const values=[...new Set(options.map(text).filter(Boolean))];const filtered=values.filter(option=>!query||normalize(option).includes(normalize(query)));
 return <div className="smart-staff-picker"><input value={open?query:selected} placeholder={placeholder} autoComplete="off" aria-label={placeholder} onFocus={()=>{setOpen(true);setQuery('')}} onChange={e=>{onChange('');setOpen(true);setQuery(e.target.value)}} onBlur={()=>setTimeout(()=>setOpen(false),150)}/>{open&&<div className="smart-staff-menu">{filtered.length?filtered.map(option=><button type="button" key={option} onMouseDown={e=>e.preventDefault()} onClick={()=>{onChange(option);setQuery('');setOpen(false)}}><b>{option}</b></button>):<div className="smart-staff-empty">Không tìm thấy lựa chọn phù hợp.</div>}</div>}</div>;
}

function SmartErrorPicker({errors,value,selectedName,onSelect,onClear,placeholder='Gõ tên hoặc mã lỗi để lọc'}:{errors:AnyRecord[];value:any;selectedName?:any;onSelect:(error:AnyRecord)=>void;onClear:()=>void;placeholder?:string}){
 const[open,setOpen]=useState(false);const[query,setQuery]=useState('');const selected=errors.find(x=>normalize(x.id)===normalize(value));const display=selected?[selected.id,selected.name].filter(Boolean).join(' - '):value?(selectedName?[value,selectedName].join(' - '):text(value)):'';const activeErrors=errors.filter(x=>!['ngung','tam dung','khong hoat dong'].some(status=>normalize(x.status).includes(status)));const filtered=activeErrors.filter(x=>!query||[x.id,x.name,x.department,x.level].some(v=>normalize(v).includes(normalize(query))));
 return <div className="smart-staff-picker"><input value={open?query:display} placeholder={placeholder} autoComplete="off" onFocus={()=>{setOpen(true);setQuery('')}} onChange={e=>{onClear();setOpen(true);setQuery(e.target.value)}} onBlur={()=>setTimeout(()=>setOpen(false),150)}/>{open&&<div className="smart-staff-menu">{filtered.length?filtered.map(x=><button type="button" key={x.id||x.name} onMouseDown={e=>e.preventDefault()} onClick={()=>{onSelect(x);setQuery('');setOpen(false)}}><b>{[x.id,x.name].filter(Boolean).join(' - ')}</b><small>{[x.department,x.level,x.score!=null?`Trừ ${x.score} điểm`:'' ].filter(Boolean).join(' · ')}</small></button>):<div className="smart-staff-empty">Không tìm thấy lỗi phù hợp.</div>}</div>}</div>;
}

function Field({label,value,onChange,type='text',children,wide=false,required=false}:{label:string;value:any;onChange:(value:string)=>void;type?:string;children?:React.ReactNode;wide?:boolean;required?:boolean}){return <label className={wide?'form-field wide':'form-field'}>{label}{children||<input type={type} value={text(value)} onChange={e=>onChange(e.target.value)} required={required}/>}</label>;}
function formIsSaving(form:AnyRecord){return Boolean(form.__saving);}

export default function Home({initialModule=null,admin=false,matrixAccess=false,creatorName,openWork=false,initialReminder=false,manager=true,who=''}:{initialModule?:MainModule|null;admin?:boolean;matrixAccess?:boolean;creatorName:string;openWork?:boolean;initialReminder?:boolean;manager?:boolean;who?:string}){
 const [menu,setMenu]=useState<MenuItem[]>(defaultMenu)
 useEffect(()=>{let active=true;const sync=()=>fetch('/api/settings/menu').then(async r=>{if(r.ok){const d=await r.json();if(active)setMenu(normalizeMenu(d.items))}}).catch(()=>{});void sync();window.addEventListener('ksnk-menu-updated',sync);return()=>{active=false;window.removeEventListener('ksnk-menu-updated',sync)}},[])

 const {team,rows:workRows,select,selection}=useWorkFeed();
 const bounds=useMemo(monthBounds,[]);const[active,setActive]=useState<MainModule|null>(initialReminder?'reminders':openWork?'tasks':initialModule);const[payload,setPayload]=useState<AnyRecord>({rows:[],staff:[],departments:[]});const[homeAlerts,setHomeAlerts]=useState<AnyRecord[]>([]);const[health,setHealth]=useState<AnyRecord|null>(null);const[appSettings,setAppSettings]=useState({unitName:'BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN',softwareName:'HỆ THỐNG QUẢN LÝ KSNK',logoUrl:''});const[loading,setLoading]=useState(false);const[error,setError]=useState('');const[loginError,setLoginError]=useState('');const[refresh,setRefresh]=useState(0);const[modal,setModal]=useState<AnyRecord|null>(null);const[modalError,setModalError]=useState('');const[modalChoices,setModalChoices]=useState<AnyRecord|null>(null);const[workOpenError,setWorkOpenError]=useState('');const[form,setForm]=useState<AnyRecord>({});const[pendingAlert,setPendingAlert]=useState<AnyRecord|null>(null);const[menuOpen,setMenuOpen]=useState(true);const[dismissedAlertKeys,setDismissedAlertKeys]=useState<string[]>([]);const[alertActionKey,setAlertActionKey]=useState('');const[moduleRequestSequence]=useState(()=>({value:0}));const[homeAlertRequestSequence]=useState(()=>({value:0}));
 const[filters,setFilters]=useState<AnyRecord>({from:initialModule==='alerts'?'':bounds.from,to:initialModule==='alerts'?'':initialModule==='reports'?dayVN():bounds.to,department:'',person:'',manager:'',title:'',priority:'',workType:'',status:'',approvalStatus:'',alertLevel:'',readStatus:'all',assignees:[],statuses:[],formCode:'',type:'TUẦN',reportSection:REPORT_DEFAULT_SECTION_IDS});
 useEffect(()=>{try{const stored=window.localStorage.getItem('ksnk.dismissed-alerts.v2.'+who);if(stored){const parsed=JSON.parse(stored);if(Array.isArray(parsed))setDismissedAlertKeys(parsed.filter((item):item is string=>typeof item==='string'));}}catch{/* localStorage may be unavailable in private browsing. */}},[]);
 const dismissAlert=useCallback((alert:AnyRecord)=>{const key=alertKey(alert);setDismissedAlertKeys(previous=>{const next=[...new Set([...previous,key])].slice(-500);try{window.localStorage.setItem('ksnk.dismissed-alerts.v2.'+who,JSON.stringify(next));}catch{/* Keep the in-memory dismissal when storage is unavailable. */}return next;});},[]);
 useEffect(()=>{fetch('/api/health',{cache:'no-store'}).then(r=>r.json()).then(setHealth).catch(()=>setHealth({ok:false}));},[]);
 useEffect(()=>{if(!admin)return;const loadSettings=async()=>{try{const general=await fetch('/api/settings/general?logo=1',{cache:'no-store'}).then(r=>r.json());if(general.ok)setAppSettings({unitName:general.unitName,softwareName:general.softwareName,logoUrl:general.logoUrl||''});}catch{ /* Settings are optional during the first render. */ }};void loadSettings();window.addEventListener('ksnk-general-settings-updated',loadSettings);return()=>window.removeEventListener('ksnk-general-settings-updated',loadSettings);},[admin]);
 useEffect(()=>{try{sessionStorage.setItem('nk.appearance',JSON.stringify({menu,settings:appSettings}))}catch{/* Optional presentation cache. */}},[menu,appSettings])
 useEffect(()=>{
  if(!initialModule||active===initialModule)return
  const url=new URL(window.location.href)
  if(url.searchParams.has('module')){url.searchParams.delete('module');window.history.replaceState(window.history.state,'',url)}
 },[active,initialModule])
 const load=useCallback(async(quiet=false)=>{if(!active||active==='settings')return;const requestId=++moduleRequestSequence.value;let responseStatus=0;if(!quiet)setLoading(true);setError('');try{const query=paramsFor(active,filters);const r=await fetch('/api/modules?'+query+(active==='checklists'?'&checklistMode=headers':''),{cache:'no-store'});responseStatus=r.status;const j=await r.json();if(requestId!==moduleRequestSequence.value)return;if(!r.ok||!j.ok)throw new Error(j.detail||j.error||'Không tải được dữ liệu');if(active==='checklists')j.checklistQuery=query;setPayload(j);}catch(e){if(requestId!==moduleRequestSequence.value)return;setError(e instanceof Error?e.message:'Không tải được dữ liệu');if(!quiet)setPayload(prev=>active==='reports'&&(responseStatus===0||responseStatus>=500)&&prev.filters&&reportScopeKey(prev.filters.department,prev.filters.person)===reportScopeKey(filters.department,filters.person)?prev:{rows:[],staff:[],departments:[]});}finally{if(requestId===moduleRequestSequence.value)setLoading(false);}},[manager,active,JSON.stringify(filters),refresh,moduleRequestSequence]);
 useEffect(()=>{
  const id=window.setTimeout(()=>void load(),active==='reports'?0:150)
  return ()=>{window.clearTimeout(id);moduleRequestSequence.value++}
 },[load,active,moduleRequestSequence]);
 useEffect(()=>{
  if(active!=='tasks')return;
  let wake=0;const refreshVisible=()=>{if(!document.hidden&&!wake)wake=window.setTimeout(()=>{wake=0;if(!document.hidden)void load(true)},backgroundDelay(180));};
  const changed=(event:MessageEvent)=>{if(event.origin===location.origin&&event.data?.type==='ksnk-work-updated')refreshVisible();};
  window.addEventListener('message',changed);
  document.addEventListener('visibilitychange',refreshVisible);
  window.addEventListener('focus',refreshVisible);
  window.addEventListener('ksnk-live',refreshVisible);
  return ()=>{clearTimeout(wake);document.removeEventListener('visibilitychange',refreshVisible);window.removeEventListener('ksnk-live',refreshVisible);window.removeEventListener('message',changed);window.removeEventListener('focus',refreshVisible);};
 },[active,load]);
 useEffect(()=>{if(active!=='alerts')return;const levels=Array.isArray(payload.options?.alertLevels)?payload.options.alertLevels as string[]:[];setFilters(previous=>{const current=Array.isArray(previous.optionsAlertLevels)?previous.optionsAlertLevels as string[]:[];if(current.length===levels.length&&current.every((item,index)=>item===levels[index]))return previous;return {...previous,optionsAlertLevels:levels};});},[active,payload.options?.alertLevels]);
 const [alertReady,alertsLoaded]=useState(false)
 const [homeAlertError,setHomeAlertError]=useState('');
 const alertsFetched=useRef(0);
 const loadHomeAlerts=useCallback(async()=>{if(active)return;const requestId=++homeAlertRequestSequence.value;try{const response=await fetch('/api/modules?module=alerts',{cache:'no-store'});readPressure(response);const result=await response.json();if(requestId!==homeAlertRequestSequence.value)return;if(!response.ok||!result.ok)throw new Error(result.error||result.detail||'Không tải được cảnh báo mới nhất');alertsFetched.current=Date.now();alertsLoaded(true);setHomeAlertError('');setHomeAlerts(recordArray(result.rows));}catch(error){if(requestId===homeAlertRequestSequence.value)setHomeAlertError(error instanceof Error?error.message:'Không tải được cảnh báo');}},[manager,active,homeAlertRequestSequence]);
 const markAlertRead=useCallback(async(alert:AnyRecord,read=true)=>{const key=alertKey(alert);if(!key)return;setAlertActionKey(key);setError('');try{const response=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'alerts',op:read?'read':'unread',alertKey:key,alert})});const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Không cập nhật được trạng thái đọc cảnh báo.');const update=(rows:AnyRecord[])=>rows.map(x=>alertKey(x)===key?{...x,isRead:read,readAt:read?new Date().toISOString():''}:x)
 setHomeAlerts(prev=>update(prev));if(active==='alerts')setPayload(prev=>{const rows=update(recordArray(prev.rows)).filter(x=>!['read','unread'].includes(filters.readStatus)||!!x.isRead===(filters.readStatus==='read'));return {...prev,rows,total:rows.length}})
 }catch(reason){setError(reason instanceof Error?reason.message:'Không cập nhật được trạng thái đọc cảnh báo.');}finally{setAlertActionKey(current=>current===key?'':current);}},[active,filters.readStatus]);
 useEffect(()=>{void loadHomeAlerts();if(active)return;let wake=0;const refreshVisible=(event:Event)=>{if(event.type!=="ksnk-live"&&Date.now()-alertsFetched.current<15000)return;if(!document.hidden&&!wake)wake=window.setTimeout(()=>{wake=0;if(!document.hidden)void loadHomeAlerts()},backgroundDelay(200));};window.addEventListener('ksnk-live',refreshVisible);window.addEventListener('focus',refreshVisible);document.addEventListener('visibilitychange',refreshVisible);return()=>{clearTimeout(wake);window.removeEventListener('ksnk-live',refreshVisible);window.removeEventListener('focus',refreshVisible);document.removeEventListener('visibilitychange',refreshVisible);};},[loadHomeAlerts,refresh]);
 const departments=useMemo<string[]>(()=>{const values=(Array.isArray(payload.departments)&&payload.departments.length?payload.departments:BASE_DEPARTMENTS) as string[];return [...new Set<string>(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));},[payload.departments]);
 const staffNames=useMemo(()=>((payload.staff||[]) as AnyRecord[]).map(x=>x.name).filter(Boolean),[payload.staff]);
 useEffect(()=>{const department=text(payload.fixedDepartment),person=text(payload.fixedPerson);if(!department)return;setFilters(previous=>previous.department===department&&previous.person===(person||previous.person)?previous:{...previous,department,person:person||previous.person});},[payload.fixedDepartment,payload.fixedPerson]);
 function setFilter(name:string,value:any){setFilters((prev:AnyRecord)=>({...prev,[name]:value}));}
 useEffect(()=>{const small=matchMedia(menuOverlay);const change=()=>setMenuOpen(!small.matches);change();small.addEventListener('change',change);return()=>small.removeEventListener('change',change)},[])
 function openModule(key:MainModule){
  if(active===key){window.scrollTo(0,0);setRefresh(v=>v+1);return}
  moduleRequestSequence.value++;
  setLoading(key!=='settings');
  if(key==='alerts')setFilters(prev=>({...prev,from:'',to:'',department:'',person:'',manager:'',title:'',priority:'',workType:'',status:'',approvalStatus:'',alertLevel:'',readStatus:'all',assignees:[],statuses:[],formCode:''}))
  if(key==='reports')setFilters(prev=>({...prev,from:dayVN().slice(0,8)+'01',to:dayVN(),reportSection:REPORT_DEFAULT_SECTION_IDS,formCode:'',workType:'',department:'',person:'',manager:'',status:'',title:'',priority:'',approvalStatus:'',assignees:[],statuses:[]}));
  setActive(key);setError('');setPayload({rows:[],staff:[],departments:[]});}
 useEffect(()=>{const onOpen=(event:Event)=>{const key=(event as CustomEvent<string>).detail;if(key==='reminders'||key==='tasks'){if(active!==key){setActive(key);setError('');setPayload({rows:[],staff:[],departments:[]});}window.scrollTo(0,0);}};window.addEventListener('ksnk-open-module',onOpen);return()=>window.removeEventListener('ksnk-open-module',onOpen);},[active]);
 function openAlert(alert:AnyRecord){setPendingAlert(alert);setFilters((prev:AnyRecord)=>({...prev,from:'',to:'',department:alert.department||prev.department,person:alert.person||prev.person,manager:alert.managerName||prev.manager,approvalStatus:alert.approvalStatus||prev.approvalStatus}));const target=alert.target==='plans'||alert.target==='issues'?'plans':alert.target==='staff'?'staff':alert.target==='alerts'?'alerts':alert.target==='reminders'?'reminders':alert.target==='violations'?'violations':alert.target==='checklists'?'checklists':'tasks';openModule(target);}
 function filterAlertManager(managerName:string){setPendingAlert(null);setFilters((prev:AnyRecord)=>({...prev,from:'',to:'',manager:managerName,approvalStatus:'CHỜ PHÊ DUYỆT'}));openModule('alerts');}
 function openCreate(key:FormModule,initial:AnyRecord={}){if(['tasks','reminders'].includes(key))select('');
  const today=new Date().toISOString().slice(0,10);let next:AnyRecord={};
  if(key==='tasks')next={taskId:`CV${Date.now()}`,department:filters.department||'',assigner:'',workType:'',priority:'TRUNG BÌNH',status:'CHƯA BẮT ĐẦU',evalStatus:'CHƯA BẮT ĐẦU',startDate:today};
  if(key==='reminders')next={reminderId:`NV${Date.now()}`,date:today,status:'CHƯA THỰC HIỆN',daily:false};
  if(key==='staff')next={department:payload.fixedDepartment||filters.department||'',status:'Đang làm việc',annualLeaveEntitlement:''};
  if(key==='violations')next={id:`VP${Date.now()}`,date:today,status:'Chưa xử lý'};
  if(key==='plans'){const type=text(filters.type||'TUẦN').toUpperCase();const dates=planDefaultDates(type,type==='THÁNG'?(filters.from||today):today);next={id:`KH${Date.now()}`,type,weekday:type==='TUẦN'?planWeekdayValue(dates.from):'',fromDate:dates.from,toDate:dates.to,status:'CHƯA BẮT ĐẦU'};}
  if(key==='issues')next={id:`TT${Date.now()}`,date:today,status:'CHƯA KHẮC PHỤC'};
  if(key==='reports')next={opinionId:`YK${Date.now()}`,fromDate:filters.from,toDate:filters.to,department:payload.fixedDepartment||filters.department,status:'Đã lưu'};
  if(key==='checklists')next={department:payload.teamChecklist?payload.departments?.[0]||'':'',date:today,details:[],requestId:crypto.randomUUID()};
  if(key==='checklistForm')next={status:'Hoạt động'};
  if(key==='checklistCriterion')next={status:'Hoạt động',allowImage:'Có',order:1};
  if(key==='violationError')next={status:'Hoạt động',level:'Nhắc nhở',score:0};
  if(key==='feedback')next={from:filters.from,to:filters.to,department:filters.department,person:filters.person};
  if(key==='rule')next={status:'Hoạt động',color:'#6C757D'};
  next={...next,...initial};
  if(key==='tasks'||key==='reminders'){next.assigner=creatorName;next.__workCreateId=crypto.randomUUID();next.__workChecklistDraft=[];if(payload.module===key&&payload.workCreateScope){next.__workChoicesReady=true;if(key==='tasks'&&payload.workCreateScope==='self'){const name=payload.fixedPerson||creatorName;next.assignee=name;next.lead=name;next.department=payload.fixedDepartment||recordArray(payload.staff).find(p=>sameValue(p.name,name))?.department||'';}}}
  if(key==='checklists'&&initial.formCode){const selected=(payload.forms||[]).find((item:AnyRecord)=>sameValue(item.code,initial.formCode));next.formName=selected?.name||'';next.department=selected?.department||next.department||'';next.details=(payload.criteria||[]).filter((item:AnyRecord)=>sameValue(item.formCode,initial.formCode)).sort((a:AnyRecord,b:AnyRecord)=>Number(a.order||0)-Number(b.order||0)).map((item:AnyRecord)=>({criterionCode:item.id,group:item.group,content:item.content,detail:item.detail,order:item.order,allowImage:item.allowImage||'Có',result:'',note:''}));}
  setModalChoices((key==='tasks'||key==='reminders')&&!next.__workChoicesReady?{module:key,staff:[],reminderRecipients:[],observerDirectory:[]}:null);setModalError('');setForm(next);setModal({module:key});
 }
 useEffect(()=>{
  const key=modal?.module,id=form.__workCreateId;
  if(!id||modal?.row_no||(key!=='tasks'&&key!=='reminders')||form.__workChoicesReady)return;
  const controller=new AbortController();
  void fetch('/api/modules?module='+key,{cache:'no-store',signal:controller.signal}).then(async response=>{const data=await response.json();if(!response.ok||!data.ok||!data.workCreateScope)throw Error(data.error||'Không tải được quyền và danh mục nhân viên.');if(controller.signal.aborted)return;setModalChoices(data);setForm(prev=>{if(prev.__workCreateId!==id)return prev;const name=data.fixedPerson||creatorName;return {...prev,__workChoicesReady:true,...(key==='tasks'&&data.workCreateScope==='self'?{assignee:name,lead:name,department:data.fixedDepartment||recordArray(data.staff).find(p=>sameValue(p.name,name))?.department||''}:{})};});}).catch(error=>{if(!controller.signal.aborted)setModalError(error instanceof Error?error.message:'Không tải được danh mục. Vui lòng mở lại biểu mẫu.');});
  return()=>controller.abort();
 },[modal?.module,modal?.row_no,form.__workCreateId,form.__workChoicesReady,creatorName]);
 useEffect(()=>{
  if(active!=='tasks'||!payload.module||payload.module!=='tasks'||loading||modal)return
  const key='meeting-task-'+who
  const stored=sessionStorage.getItem(key)
  if(!stored)return
  sessionStorage.removeItem(key)
  const {id}=JSON.parse(stored)
  void fetch('/api/resources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'task',id,who})}).then(async res=>{
   if(!res.ok)throw Error()
   const data=await res.json()
   openCreate('tasks',{title:'Sau họp · '+data.title})
  }).catch(()=>setError('Không mở được cuộc họp. Kiểm tra quyền tạo việc.'))
 },[active,payload,loading,who,modal])
 function openEdit(key:FormModule,row:AnyRecord){
  setModalChoices(null);
  const workEditor=['tasks','reminders','taskApproval'].includes(key);
  const kind=key==='reminders'?'reminder':'task';
  const sourceId=Number(row.sourceId||0);
  const linked=workEditor&&sourceId>0?workRows.find(x=>x.item.kind===kind&&Number(x.item.source_row)===sourceId):undefined;
  setModalError('');
  const taskForm=key==='tasks'?{...row,workType:taskWorkType(row.workType||row['Loại công việc'])}:row;
  setForm({...taskForm,__module:key,...(key==='checklists'?{requestId:crypto.randomUUID()}:{})});
  setModal({module:key,row_no:row.row_no,source:row,threadId:linked?.item.id||'',chatLoading:workEditor&&sourceId>0&&!linked});
  if(workEditor&&sourceId>0&&!linked){
   void fetch('/api/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'sourceThreadById',kind,sourceId})})
    .then(async response=>{const result=await response.json();if(!response.ok||!result.id)throw new Error(result.error||'Không tìm thấy trò chuyện của tác vụ');return result.id as string;})
    .then(id=>setModal(current=>current?.source?.sourceId===row.sourceId&&current?.module===key?{...current,threadId:id,chatLoading:false}:current))
    .catch(error=>setModal(current=>current?.source?.sourceId===row.sourceId&&current?.module===key?{...current,threadId:'',chatLoading:false,chatError:error instanceof Error?error.message:'Chưa liên kết được trò chuyện'}:current));
  }
 }

 // Một luồng mở thống nhất: bấm tin mới => biểu mẫu Giao việc/Nhắc việc trái 60%, chat phải 40%.
 useEffect(()=>{
  let mounted=true,request=0;
  const show=async(threadId:string)=>{
   if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(threadId))return;
   const seq=++request;setWorkOpenError('');
   try{
    const response=await fetch('/api/modules?workThread='+encodeURIComponent(threadId),{cache:'no-store'});
    const result=await response.json();
    if(!response.ok||!result.ok||!result.row)throw new Error(result.error||'Không mở được tác vụ này.');
    if(!mounted||seq!==request)return;
    const moduleName:FormModule=result.kind==='reminder'?'reminders':'tasks';
    const row=result.row as AnyRecord;
    const input=moduleName==='tasks'?{...row,workType:taskWorkType(row.workType||row['Loại công việc'])}:row;
    setModalChoices(null);setModalError('');setForm({...input,__module:moduleName});
    setModal({module:moduleName,row_no:row.row_no,source:row,threadId,fromInbox:true,canEdit:result.canEdit===true});
    try{
     const optionsResponse=await fetch('/api/modules?module='+moduleName,{cache:'no-store'});
     const optionsData=await optionsResponse.json();
     if(mounted&&seq===request&&optionsResponse.ok&&optionsData.ok)setModalChoices(optionsData);
    }catch{/* Giữ tác vụ và chat hoạt động khi tải danh mục bị lỗi */}
   }catch(error){if(mounted&&seq===request)setWorkOpenError(error instanceof Error?error.message:'Không tải được tác vụ.')}
  };
  const onOpen=(event:Event)=>{const thread=(event as CustomEvent<string>).detail;if(typeof thread==='string')void show(thread)};
  window.addEventListener('ksnk-show-legacy-work',onOpen);
  const initial=new URLSearchParams(location.search).get('thread');
  if(initial)void show(initial);
  return ()=>{mounted=false;request++;window.removeEventListener('ksnk-show-legacy-work',onOpen)};
 },[]);
 function openTaskApproval(){
  if(!modal||modal.module!=='tasks')return;
  if(form.__dirty){setModalError('Có thay đổi chưa lưu. Hãy bấm LƯU DỮ LIỆU trước khi xin phê duyệt để tránh sai nội dung công việc.');return;}
  if(!modal.threadId){setModalError('Chưa kết nối được trò chuyện của tác vụ. Hãy mở lại công việc trước khi xin phê duyệt.');return;}
  if(isWaitingManager(form.approvalStatus)||normalize(form.approvalStatus)==='da phe duyet'){setModalError('Tác vụ đã gửi hoặc đã được phê duyệt. Không thể gửi yêu cầu trùng.');return;}
  setModalError('');
  setForm(previous=>({...previous,__module:'taskApproval',approvalAction:'request',approvalRequest:previous.approvalRequest||'',managerName:'',managerId:'',managerAccountId:''}));
  setModal(current=>current?{...current,module:'taskApproval',fromTaskEdit:true,fromApprovalShortcut:false}:current);
 }
 // Nút trạng thái chỉ điều hướng đến chi tiết phê duyệt: không gửi lại yêu cầu.
 async function openApprovalStatus(){
  if(!modal||modal.module!=='tasks')return;
  if(formIsSaving(form))return;
  if(form.__dirty){setModalError('Công việc có thay đổi chưa lưu. Hãy LƯU DỮ LIỆU trước khi mở phê duyệt.');return;}
  const thread=modal.threadId as string|undefined;
  if(!thread){setModalError('Chưa có liên kết phê duyệt của tác vụ. Hãy mở lại tác vụ để kết nối.');return;}
  setModalError('');
  try{
   const response=await fetch('/api/modules?workThread='+encodeURIComponent(thread),{cache:'no-store'});
   const data=await response.json();
   if(!response.ok||!data.ok||data.kind!=='task'||!data.row)throw new Error(data.error||'Không đọc được chi tiết phê duyệt tác vụ.');
   // Cấp quản lý được chuyển vào cùng bảng phê duyệt; chỉ người đủ quyền mới có thao tác duyệt.
   const pending=isWaitingManager(data.row.approvalStatus);
   const review=Boolean(pending&&data.canReview===true);
   setForm({...data.row,__module:'taskApproval',approvalAction:review?'review':'view',__dirty:false});
   setModal(current=>current?.module==='tasks'&&current?.threadId===thread?
    {...current,module:'taskApproval',fromTaskEdit:true,fromApprovalShortcut:true,canReviewApproval:review,managementAccount:data.managerAccount===true}:current);
  }catch(reason){setModalError(reason instanceof Error?reason.message:'Không mở được nội dung phê duyệt.');}
 }
 function backToTask(){
  if(!modal||modal.module!=='taskApproval')return;
  setModalError('');
  setForm(previous=>({...previous,__module:'tasks',approvalAction:undefined,managerAccountId:''}));
  setModal(current=>current?{...current,module:'tasks',fromTaskEdit:false,fromApprovalShortcut:false}:current);
 }
 function change(name:string,value:any){if(name==='status'&&modal?.module==='tasks'&&employeeCompleted(value)&&!hasManagerEvaluation(form.evalStatus)){setModalError(TASK_EVALUATION_WARNING);return;}setForm((prev:AnyRecord)=>{
  let assignment:AnyRecord={};
  if(modal?.module==='tasks'&&(name==='lead'||name==='assignee')){
   const names=text(name==='assignee'?value:prev.assignee).split(/[,;|]/).map(item=>item.trim()).filter(Boolean);
   const lead=name==='lead'?text(value):names.find(item=>sameValue(item,prev.lead))||(names.length===1?names[0]:'');
   const candidates=recordArray(payload.staff).filter(person=>sameValue(person.name,lead));
   assignment={lead,...(lead&&candidates.length===1&&candidates[0].department?{department:candidates[0].department}:{})};
  }
  return {...prev,[name]:value,...assignment,...(name==='evalStatus'&&modal?.module==='tasks'&&evaluationCompletesTask(value)?{status:'ĐÃ HOÀN THÀNH'}:{}),...(['tasks','reminders'].includes(modal?.module||'')?{__dirty:true,__saveNotice:''}:{})};});}
 async function save(e:FormEvent){
  e.preventDefault();if(!modal||formIsSaving(form))return;setError('');setModalError('');
  // ApprovalPanel submits every decision with the current revision.
  if(modal.module==='taskApproval')return;
  if(!modal.row_no&&['tasks','reminders'].includes(modal.module)&&!form.__workChoicesReady){setModalError('Chưa tải được quyền và danh mục. Vui lòng mở lại biểu mẫu.');return;}
  if(modal.module==='tasks'&&!text(form.assignee).trim()){setModalError('Người thực hiện là bắt buộc trong Giao việc.');return;}setForm(prev=>({...prev,__saving:true,__evidenceProgress:'',__saveNotice:''}));
  try{
   const current=e.currentTarget as HTMLFormElement;
   const newWork=!modal.row_no&&['tasks','reminders'].includes(modal.module);
   const workChecklist:WorkChecklistItem[]=newWork?collectWorkChecklistDraft(current,Array.isArray(form.__workChecklistDraft)?form.__workChecklistDraft:[]):[];
   const imageInput=current.elements.namedItem('evidenceImageFile') as HTMLInputElement|null;
   const documentInput=current.elements.namedItem('evidenceDocumentFile') as HTMLInputElement|null;
   const legacyInput=current.elements.namedItem('evidenceFile') as HTMLInputElement|null;
   const images=imageInput?(cameraFiles.get(imageInput)||Array.from(imageInput.files||[])):[];const imageFile=images[0];const documentFile=documentInput?.files?.[0];const legacyFile=legacyInput?.files?.[0];
   const evidenceFiles=[...images,documentFile,legacyFile].filter((file,index,array):file is File=>Boolean(file)&&array.indexOf(file)===index);
   const prepared=new Map<File,File>();for(const file of evidenceFiles){let ready=preparedEvidence.get(file);if(!ready){ready=normalizedEvidence(images.includes(file)||file.type.startsWith('image/')?await prepareCameraImage(file):file);preparedEvidence.set(file,ready);}prepared.set(file,ready);}
   const checklistDetailFiles=modal.module==='checklists'?Array.from(current.querySelectorAll<HTMLInputElement>('input[data-checklist-detail-image]')).flatMap(input=>{const file=input.files?.[0];return file?[{file,input,criterion:text(input.dataset.criterionCode)}]:[]}):[];
   for(const item of checklistDetailFiles){let ready=preparedEvidence.get(item.file);if(!ready){ready=normalizedEvidence(await prepareCameraImage(item.file));preparedEvidence.set(item.file,ready);}prepared.set(item.file,ready);}
   if(modal.module==='tasks'&&!text(form.endDate).slice(0,10))throw new Error('Vui lòng nhập "Đến ngày" trước khi lưu công việc.');if(modal.module==='tasks'&&!selectedTaskWorkType(form.workType||form['Loại công việc']))throw new Error('Vui lòng chọn Phân loại công việc trước khi lưu.');
   if(modal.module==='violations'&&(!form.person||!form.staffId||!form.errorId||!form.recorder))throw new Error('Vui lòng chọn nhân viên, lỗi vi phạm và người ghi nhận từ danh mục.');
   if(modal.module==='plans'){const owner=text(form.owner).trim();const selectedOwner=(payload.staff||[]).find((person:AnyRecord)=>normalize(person.name)===normalize(owner));if(!owner)throw new Error('Người phụ trách là bắt buộc. Hãy chọn một nhân sự từ danh sách trước khi lưu.');if(!selectedOwner)throw new Error('Người phụ trách phải được chọn từ danh sách nhân sự trước khi lưu kế hoạch.');const from=text(form.fromDate).slice(0,10);const to=text(form.toDate).slice(0,10);if(!from||!to)throw new Error('Kế hoạch phải có đầy đủ ngày thực hiện.');if(to<from)throw new Error('Đến ngày không được trước Từ ngày.');if(normalize(form.type||'TUẦN')==='tuan'&&form.weekday&&planWeekdayValue(from)!==String(form.weekday))throw new Error('Thứ đã chọn không khớp với ngày thực hiện. Hãy chọn lại Thứ hoặc ngày.');}
   if(modal.module==='checklists'){
    const details=Array.isArray(form.details)?form.details as AnyRecord[]:[];
    if(!form.formCode||!form.formName)throw new Error('PHẢI CHỌN PHIẾU GIÁM SÁT trước khi lưu.');
    if(!details.length)throw new Error('Phiếu chưa có tiêu chí để chấm.');
    for(const [index,item] of details.entries()){
     const result=normalize(item.result);
     if(!result)throw new Error(`CHƯA CHỌN KẾT QUẢ tại tiêu chí số ${index+1}. Hệ thống không cho lưu phiếu chưa chấm đủ.`);
     if(!['dat','khong dat','kem','khong ap dung','na','n/a'].includes(result))throw new Error(`KẾT QUẢ KHÔNG HỢP LỆ tại tiêu chí số ${index+1}.`);
     if(['khong dat','kem'].includes(result)&&!text(item.note))throw new Error(`TIÊU CHÍ SỐ ${index+1} KHÔNG ĐẠT/KÉM phải có ghi chú lỗi trước khi lưu.`);
    }
   }
   const body:AnyRecord={module:modal.module,row_no:modal.row_no,...form};delete body.__evidenceProgress;delete body.__saveNotice;delete body.__evidenceRevision;delete body.__workCreateId;delete body.__workChoicesReady;
   if(newWork)body.__workChecklistDraft=workChecklist.map(x=>({id:x.id,group_name:x.group_name,label:x.label,done:Boolean(x.completed_at)}));else delete body.__workChecklistDraft;
   if(modal.module==='kpi'){body.op='save_report';body.fromDate=filters.from;body.toDate=filters.to;body.department=filters.department;body.person=filters.person;}
   if(['tasks','violations','reminders','plans','issues'].includes(modal.module)){const image=imageFile||(legacyFile&&legacyFile.type.startsWith('image/')?legacyFile:undefined);const document=documentFile||(legacyFile&&!legacyFile.type.startsWith('image/')?legacyFile:undefined);// Actual file names are displayed from the verified evidence table, not written before upload.
    void image;void document;}
   if(modal.module==='checklists')body.data={...form};
   const response=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();
   if(!response.ok||!result.ok)throw new Error(result.error||'Không lưu được dữ liệu');
   if(['tasks','violations','reminders','plans','issues','checklists'].includes(modal.module)&&result.row_no){setModal(prev=>prev?{...prev,row_no:result.row_no,...(result.threadId?{threadId:result.threadId,chatLoading:false}:{})}:prev);setForm(prev=>({...prev,row_no:result.row_no,...(['tasks','reminders'].includes(modal.module)?{__workChecklistDraft:[]}:{}),...(result.id?{id:result.id}:{}),...(modal.module==='tasks'?{taskId:result.id||prev.taskId}:{}),...(modal.module==='reminders'?{reminderId:result.id||prev.reminderId,person:result.person??prev.person,assigner:result.assigner??prev.assigner}:{})}));}
   if(evidenceFiles.length&&['tasks','violations','reminders','plans','issues','checklists'].includes(modal.module)){let completed=0;for(const file of evidenceFiles){setForm(prev=>({...prev,__evidenceProgress:`Đang lưu minh chứng ${completed+1}/${evidenceFiles.length}: ${file.name}`}));try{await uploadEvidence(prepared.get(file)||file,modal.module,String(result.id||form.taskId||form.reminderId||form.id||`ROW${result.row_no}`),file);}catch(error){throw Error('Hồ sơ đã lưu nhưng chưa tải được '+file.name+': '+(error instanceof Error?error.message:String(error)));}if(imageInput&&images.includes(file)){cameraFiles.set(imageInput,(cameraFiles.get(imageInput)||[]).filter(x=>x!==file));imageInput.dispatchEvent(new Event('nk-photo-saved'));}if(documentInput&&file===documentFile){documentInput.value='';documentInput.dispatchEvent(new Event('nk-document-saved'));}if(legacyInput&&file===legacyFile)legacyInput.value='';completed++;setForm(prev=>({...prev,__evidenceRevision:Number(prev.__evidenceRevision||0)+1}));}}
   if(checklistDetailFiles.length&&result.id){for(const item of checklistDetailFiles){await uploadEvidence(prepared.get(item.file)||item.file,'checklists',`${result.id}:${item.criterion||'criterion'}`,item.file);item.input.value='';}}
   if(modal.module==='reminders'){
    const savedRef=String(result.id||form.reminderId||form.id||'');
    setForm(prev=>({...prev,id:savedRef||prev.id,reminderId:savedRef||prev.reminderId,__dirty:false,__evidenceProgress:'',__saveNotice:evidenceFiles.length?'Đã lưu nhắc việc và toàn bộ '+evidenceFiles.length+' tệp minh chứng.':'Đã lưu dữ liệu nhắc việc.',__evidenceRevision:Number(prev.__evidenceRevision||0)+1}));
    setModalError('');void load(true);
    if(!modal.threadId&&!result.threadId&&result.row_no)void fetch('/api/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'sourceThread',kind:'reminder',row:Number(result.row_no),ref:savedRef})}).then(r=>r.json()).then(j=>{if(j.id)setModal(prev=>prev?.module==='reminders'&&Number(prev.row_no)===Number(result.row_no)?{...prev,threadId:j.id,chatLoading:false}:prev)}).catch(()=>{});
    return;
   }
   setModal(null);setModalError('');await load();
  }catch(e){const message=e instanceof Error?e.message:'Không lưu được dữ liệu';if(['checklists','tasks','taskApproval','plans','issues','reminders'].includes(modal.module))setModalError(message);else setError(message);}finally{setForm(prev=>({...prev,__saving:false,__evidenceProgress:''}));}
 }
 async function remove(module:FormModule,row:AnyRecord){const warning=module==='checklists'?'Xóa phiếu giám sát này sẽ xóa cả chi tiết chấm và ảnh minh chứng liên quan. Bạn có chắc chắn muốn tiếp tục?':['tasks','reminders'].includes(module)?`Xóa ${module==='tasks'?'giao việc':'nhắc việc'} “${row.title||'Không có tiêu đề'}” khỏi danh sách của tất cả người liên quan? Hệ thống lưu dấu vết và lịch sử.`:'Xóa bản ghi này?';if(!window.confirm(warning))return;try{const r=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module,op:'delete',row_no:row.row_no,type:row.type})});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error||'Không xóa được');await load();}catch(e){setError(e instanceof Error?e.message:'Không xóa được');}}
 function editLeaveEntry(row:AnyRecord,item:AnyRecord){openEdit('staff',{...row,__leaveEntry:true,__leaveAction:'edit',__leaveId:item.id,leaveDateFrom:item.fromDate,leaveDateTo:item.toDate,leaveDays:item.days??item.leaveDays??item['Số ngày nghỉ']??'',leaveNote:item.note||''});}
 async function removeLeaveEntry(row:AnyRecord,item:AnyRecord){if(!window.confirm(`Xóa lần nghỉ phép ${formatDate(item.fromDate)} → ${formatDate(item.toDate)} của ${row.name||'nhân sự'}?`))return;try{const r=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'staff',op:'save',row_no:row.row_no,data:row.data,...row,__leaveAction:'delete',leaveId:item.id})});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error||'Không xóa được lần nghỉ phép');setModal(null);setModalError('');await load();}catch(e){setModalError(e instanceof Error?e.message:'Không xóa được lần nghỉ phép');}}
 async function planAction(op:string,row:AnyRecord){if(op==='carry'){const label=normalize(row.type).includes('thang')?'tháng sau':'tuần sau';if(!window.confirm(`Chuyển kế hoạch này sang ${label}? Bản kế hoạch cũ vẫn được giữ để tra cứu lịch sử.`))return;}try{const r=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'plans',op,row_no:row.row_no,type:row.type,id:row.id})});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error||'Không cập nhật được kế hoạch');await load();}catch(e){setError(e instanceof Error?e.message:'Không cập nhật được kế hoạch');}}
  async function toggleReminder(row:AnyRecord,daily:boolean){try{const r=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'reminders',op:'daily',row_no:row.row_no,daily})});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error||'Không cập nhật được nhắc hàng ngày');setPayload(prev=>{const field=active==='tasks'?'reminders':'rows';return {...prev,[field]:recordArray(prev[field]).map(item=>item.row_no===row.row_no?{...item,daily:j.daily,remindDaily:j.daily,status:j.status??item.status}:item)}});}catch(e){setError(e instanceof Error?e.message:'Không cập nhật được nhắc hàng ngày');}}
 async function inlineUpdate(body:AnyRecord){try{const r=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'reports',op:'inline',...body})});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error||'Không cập nhật được báo cáo');await load();return true;}catch(e){setError(e instanceof Error?e.message:'Không cập nhật được báo cáo');return false;}}
 function resetFilters(){setFilters(previous=>({from:active==='alerts'?'':bounds.from,to:active==='alerts'?'':bounds.to,department:payload.fixedDepartment||'',person:payload.fixedPerson||'',manager:'',title:'',priority:'',workType:'',status:'',approvalStatus:'',alertLevel:'',readStatus:'all',optionsAlertLevels:previous.optionsAlertLevels||[],assignees:[],statuses:[],formCode:'',type:'TUẦN',reportSection:REPORT_DEFAULT_SECTION_IDS}));}
  useEffect(()=>{if(!pendingAlert||loading||!active)return;if(pendingAlert.target==='staff'&&!pendingAlert.row_no&&!pendingAlert.id){setPendingAlert(null);return;}const source=pendingAlert.target==='reminders'?(payload.reminders||[]):pendingAlert.target==='issues'?(payload.issues||[]):(payload.rows||[]);const match=source.find((x:AnyRecord)=>x.row_no===pendingAlert.row_no||x.id===pendingAlert.id||x.taskId===pendingAlert.id);if(match){const approvalAction=approvalActionForAlert(pendingAlert);const editModule=(approvalAction?'taskApproval':pendingAlert.target==='reminders'?'reminders':pendingAlert.target==='issues'?'issues':pendingAlert.target==='staff'?'staff':active) as FormModule;openEdit(editModule,approvalAction?{...match,approvalAction}:match);setPendingAlert(null);}},[pendingAlert,loading,active,payload]);
 const inlineEditor=!!modal&&['tasks','reminders','taskApproval'].includes(modal.module);
 const editor=modal&&<EditModal approvalShortcut={Boolean(modal.fromApprovalShortcut)} readOnly={modal.fromInbox&&modal.canEdit===false&&!(modal.module==='taskApproval'&&modal.canReviewApproval===true)} conversationId={modal.threadId||''} conversationLoading={Boolean(modal.chatLoading)} conversationError={modal.chatError||''} module={modal.module as FormModule} form={form} payload={modalChoices||payload} departments={departments} change={change} error={modalError} onClose={()=>{if(!formIsSaving(form)){const fromInbox=Boolean(modal?.fromInbox);setModalError('');setModalChoices(null);setModal(null);if(fromInbox)window.dispatchEvent(new Event('ksnk-work-closed'));}}} onDismissError={()=>setModalError('')} onSave={save} onRequestApproval={openTaskApproval} onOpenApprovalStatus={()=>void openApprovalStatus()} onBackToTask={backToTask} onWorkDeleted={()=>{setModal(null);setModalError('');setModalChoices(null);window.dispatchEvent(new Event('ksnk-work-closed'));void load();}} onApprovalChanged={async()=>{
  const thread=modal.threadId;
  void load(true);
  try{
   const response=await fetch('/api/modules?workThread='+encodeURIComponent(thread),{cache:'no-store'});
   const data=await response.json();
   if(!response.ok||!data.row)throw Error(data.error||'Không tải được chi tiết đã cập nhật.');
   setForm(previous=>previous.sourceId===data.row.sourceId&&!previous.__dirty?{...previous,...data.row}:previous);
  }catch(reason){setModalError(reason instanceof Error?reason.message:'Không tải được chi tiết đã cập nhật.');}
 }} onLeaveEdit={editLeaveEntry} onLeaveRemove={removeLeaveEntry}/>;
 const activeAlerts=homeAlerts.filter(a=>actionable(a,dismissedAlertKeys))
 const moduleScreen=active&&<ModuleScreen key={active} onReportApply={next=>{setFilters(prev=>({...prev,...next}));setRefresh(v=>v+1)}} editor={null} editorKind={modal?.module==='reminders'?'reminders':'tasks'} initialReminder={initialReminder} manager={manager} module={active} payload={payload} loading={loading} error={error} filters={filters} managerFilter={filters.manager} setFilter={setFilter} departments={departments} staffNames={staffNames} onReset={resetFilters} onCreate={()=>openCreate(active)} onCreateChecklist={(formCode?:string)=>openCreate('checklists',formCode?{formCode}: {})} onCreateReminder={()=>openCreate('reminders')} onCreateError={()=>openCreate('violationError')} onCreateForm={()=>openCreate('checklistForm')} onCreateCriterion={()=>openCreate('checklistCriterion')} onCreateFeedback={()=>openCreate('feedback')} onCreateRule={()=>openCreate('rule')} onEdit={(row:AnyRecord)=>openEdit((row.__module||active) as FormModule,row)} onRemove={(row:AnyRecord)=>remove((row.__module||active) as FormModule,row)} onPlanAction={planAction} onInline={inlineUpdate} onOpenAlert={openAlert} onReadAlert={(alert,read)=>void markAlertRead(alert,read)} onReadAlertBusyKey={alertActionKey} onDismissAlert={dismissAlert} dismissedAlertKeys={dismissedAlertKeys} onFilterManager={filterAlertManager} onBack={()=>{setPendingAlert(null);setActive(null);setMenuOpen(true)}} onToggleDaily={(row,daily)=>toggleReminder(row,daily)} onReload={()=>setRefresh(x=>x+1)}/>;
 return <div className={'app-shell '+(menuOpen?'menu-is-open':'menu-is-closed')+(['tasks','reminders'].includes(active||'')?' work-screen-fluid':active===null?' home-screen-fluid':'')}>{workOpenError&&<div className="nk-work-open-error" role="alert"><span>{workOpenError}</span><button type="button" onClick={()=>setWorkOpenError('')} aria-label="Đóng thông báo lỗi">✕</button></div>}<Navigation menu={menu.filter(m=>manager||m.key!=='settings')} settings={appSettings} name={creatorName}
   connected={health===null?null:Boolean(health.ok&&health.supabaseDatabaseReachable)}
   unread={active===null&&alertReady&&!homeAlertError?activeAlerts.filter(x=>!x.isRead).length:undefined} active={active} open={menuOpen} toggle={setMenuOpen} admin={admin}
   onSelect={key=>{
    if(active==='alerts'&&key!=='alerts')setFilters(previous=>({...previous,from:bounds.from,to:bounds.to,manager:'',person:'',department:'',approvalStatus:'',alertLevel:'',readStatus:'all'}))
    if(key==='home'){moduleRequestSequence.value++;setActive(null);setPendingAlert(null);setError('');setLoading(false)}
    else openModule(key)
    if(matchMedia(menuOverlay).matches)setMenuOpen(false)
    window.scrollTo(0,0)
   }}/>
  <div className="app-main" data-module-view={active||'home'}>
  {health&&!(health.ok&&health.supabaseDatabaseReachable)&&<p className="error-box" role="alert">Chưa kết nối được dữ liệu. Hãy kiểm tra kết nối trước khi lưu.</p>}
  {active===null
 ? <WorkCenter key={active||'home'} manager={manager} who={who}
     alerts={<>{(homeAlertError||error)&&<p role="alert">{homeAlertError||error}</p>}
      <button className="alert-bridge" type="button" onClick={()=>openModule('alerts')}><SlidersHorizontal size={17}/> Cảnh báo
       {!homeAlertError&&!alertReady&&<span>Đang tải…</span>}{!homeAlertError&&alertReady&&<><strong>{activeAlerts.length} cần xử lý</strong><span>{activeAlerts.filter(a=>!a.isRead).length} chưa đọc</span></>}<b> Xem và xử lý →</b>
      </button>
      <Overview alerts={alertReady&&!homeAlertError?activeAlerts:undefined} manager={manager} onOpen={openModule}/></>}/>
 : moduleScreen} {editor}</div></div>;
}



const ALERT_LEVEL_ORDER=['QUÁ HẠN','HỢP ĐỒNG QUÁ HẠN','HẾT HẠN HÔM NAY','HÔM NAY','MỚI GIAO','CHỜ QUẢN LÝ PHÊ DUYỆT','CHỜ NHÂN VIÊN PHẢN HỒI','PHẢN HỒI MỚI','CÒN 1–3 NGÀY','1–3 NGÀY','CÒN 4–10 NGÀY','4–7 NGÀY','TRONG TUẦN','TRONG THÁNG','NHẮC HÀNG NGÀY','NHẮC'];
function alertLevelRank(value:any){const index=ALERT_LEVEL_ORDER.findIndex(item=>sameValue(item,value));return index<0?ALERT_LEVEL_ORDER.length:index;}
function AlertLevelButtons({levels,value,onChange}:{levels:string[];value:string;onChange:(value:string)=>void}){if(!levels.length)return null;return <div className="home-alert-level-filter" aria-label="Lọc theo mức cảnh báo"><b>Mức cảnh báo:</b><div>{<button type="button" className={!value?'active':''} onClick={()=>onChange('')}>TẤT CẢ</button>}{levels.map(level=><button type="button" key={level} className={sameValue(value,level)?'active':''} onClick={()=>onChange(sameValue(value,level)?'':level)}>{level}</button>)}</div></div>;}

function WorkCenter({manager,who,alerts}:{manager:boolean;who:string;alerts:React.ReactNode}){
 const [view,setView]=useState('overview');
 const views=[['overview','Chỉ số và biểu đồ'],['work','Việc cần xử lý'],['agenda','Lịch công việc']];
 return <section className="work-center">
  <header className="work-heading"><div className="page-heading"><h2>Báo cáo tổng quan</h2><span className="today" suppressHydrationWarning><CalendarDays size={16}/>{new Date().toLocaleDateString('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Ho_Chi_Minh'})}</span></div>
   <nav className="task-view-tabs" aria-label="Nội dung trang chủ">
    {views.map(([id,label])=><button type="button" key={id} className={view===id?'active':''} aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}
   </nav>
  </header>
  {view==='overview'?alerts:view==='work'?<WorkBoard home manager={manager} who={who}/>:<WorkAgenda/>}
  {view!=='overview'&&<HomeWorkInbox/>}
 </section>;
}



function FilterBar({module,filters,setFilter,departments,staffNames,staff,managerStaff,onReset,onReload}:{module:MainModule;filters:AnyRecord;setFilter:(key:string,value:any)=>void;departments:string[];staffNames:string[];staff:AnyRecord[];managerStaff:AnyRecord[];onReset:()=>void;onReload:()=>void}){
 const dates=['tasks','violations','checklists','plans','reports','kpi'].includes(module);
 const taskStaffObjects=staff.filter(x=>!filters.department||normalize(x.department)===normalize(filters.department));
 const taskStaff=taskStaffObjects.map(x=>x.name).filter(Boolean);
 const taskStaffNames=taskStaff.length?taskStaff:staffNames;
 return <form className="module-filters" onSubmit={e=>{e.preventDefault();onReload();}}>
  {dates&&<><label>Từ ngày<input type="date" value={filters.from||''} onChange={e=>setFilter('from',e.target.value)}/></label><label>Đến ngày<input type="date" value={filters.to||''} onChange={e=>setFilter('to',e.target.value)}/></label></>}
  {['staff','tasks','violations','checklists','plans','reports','kpi','alerts'].includes(module)&&<label>Bộ phận<select value={filters.fixedDepartment||filters.department||filters.selectedDepartment||''} disabled={Boolean(filters.fixedDepartment)} onChange={e=>{setFilter('department',e.target.value);setFilter('person','');}}>{!filters.selectedDepartment||filters.fixedDepartment?<option value="">Tất cả bộ phận</option>:null}{departments.map(x=><option key={x}>{x}</option>)}</select></label>}
  {['violations','checklists','plans','reports'].includes(module)&&<label className="filter-wide">Nhân viên<SmartStaffPicker staff={taskStaffObjects.length?taskStaffObjects:staff} value={filters.person||''} onChange={x=>setFilter('person',x)} placeholder="Gõ tên hoặc mã → lọc → chọn" showPosition/></label>}
  {module==='alerts'&&<label className="filter-wide">Tên nhân viên / quản lý được cảnh báo<SmartStaffPicker staff={staff} value={filters.manager||filters.person} onChange={x=>{const selected=staff.find(y=>sameValue(y.name,x));if(selected?.isManager){setFilter('manager',x);setFilter('person','');setFilter('approvalStatus','')}else{setFilter('person',x);setFilter('manager','');}}} showPosition placeholder="Gõ tên → lọc → chọn; kết quả hiện cả Chức vụ"/></label>}
  {['staff','kpi'].includes(module)&&<label className="filter-wide">Tìm nhân viên<SmartStaffPicker staff={taskStaffObjects.length?taskStaffObjects:staff} value={filters.person||''} onChange={x=>setFilter('person',x)} placeholder="Gõ tên hoặc mã → lọc → chọn" showPosition/></label>}
  {module==='tasks'&&<><label className="filter-wide">Tên người thực hiện<SmartStaffPicker staff={taskStaffObjects.length?taskStaffObjects:staff} value={filters.person||''} onChange={x=>setFilter('person',x)} placeholder="Gõ tên → lọc → chọn" showPosition/></label><label className="filter-wide">Tìm tiêu đề<input placeholder="Nhập tên tiêu đề..." value={filters.title||''} onChange={e=>setFilter('title',e.target.value)}/></label><label>Phân loại công việc<select value={filters.workType||''} onChange={e=>setFilter('workType',e.target.value)}><option value="">Tất cả phân loại</option>{TASK_WORK_TYPE_OPTIONS.map(option=><option key={option.key} value={option.label}>{option.label}</option>)}</select></label><label>Mức ưu tiên<select value={filters.priority||''} onChange={e=>setFilter('priority',e.target.value)}><option value="">Tất cả ưu tiên</option>{(filters.optionsPriorities||[]).map((x:string)=><option key={x}>{x}</option>)}</select></label><SmartMulti options={taskStaffNames} value={filters.assignees||[]} onChange={x=>setFilter('assignees',x)} placeholder="Nhiều người thực hiện"/><SmartMulti options={filters.optionsStatuses||[]} value={filters.statuses||[]} onChange={x=>setFilter('statuses',x)} placeholder="Nhiều trạng thái"/><label>Danh mục phê duyệt<select value={filters.approvalStatus||''} onChange={e=>setFilter('approvalStatus',e.target.value)}><option value="">Tất cả phê duyệt</option>{(filters.optionsApprovalStatuses||[]).map((x:string)=><option key={x} value={x}>{approvalLabel(x)}</option>)}</select></label><label className="filter-wide">Quản lý phê duyệt<SmartStaffPicker staff={managerStaff} value={filters.manager} onChange={x=>setFilter('manager',x)} placeholder="Gõ tên quản lý theo Chức vụ → chọn"/></label></>}
  {module==='alerts'&&<><label>Mức cảnh báo<select value={filters.alertLevel||''} onChange={e=>setFilter('alertLevel',e.target.value)}><option value="">Tất cả mức cảnh báo</option>{(filters.optionsAlertLevels||[]).map((x:string)=><option key={x} value={x}>{x}</option>)}</select></label><label>Trạng thái phê duyệt<select value={filters.approvalStatus||''} onChange={e=>setFilter('approvalStatus',e.target.value)}><option value="">Tất cả trạng thái</option>{(filters.optionsApprovalStatuses||[]).map((x:string)=><option key={x} value={x}>{approvalLabel(x)}</option>)}</select></label><label>Trạng thái đọc<select value={filters.readStatus||'all'} onChange={e=>setFilter('readStatus',e.target.value)}><option value="all">Tất cả cảnh báo</option><option value="unread">Chưa đọc</option><option value="read">Đã đọc</option></select></label></>}
  
  {module==='checklists'&&<label>Phiếu giám sát<select value={filters.formCode||''} onChange={e=>setFilter('formCode',e.target.value)}><option value="">Tất cả phiếu</option>{(filters.optionsForms||[]).map((x:AnyRecord)=><option value={x.code} key={x.code}>{x.code} - {x.name}</option>)}</select></label>}
  {module==='plans'&&<><label>Loại kế hoạch<select value={filters.type||'TUẦN'} onChange={e=>setFilter('type',e.target.value)}><option>TUẦN</option><option>THÁNG</option></select></label><label>Trạng thái<select value={filters.status||''} onChange={e=>setFilter('status',e.target.value)}><option value="">Tất cả trạng thái</option>{(filters.optionsPlanStatuses||[]).map((x:string)=><option key={x}>{x}</option>)}</select></label></>}

  <button className="filter-submit">{module==='kpi'?'TÍNH KPI':'TÌM KIẾM'}</button><button type="button" className="filter-reset" onClick={onReset}>XÓA BỘ LỌC</button>
 </form>;
}

function TaskCardHeading({row}:{row:AnyRecord}){return <><div className="task-head"><div><span className="eyebrow">{row.lead?row.lead+(text(row.assignee).split(/[,;|]/).length>1?' · +'+(text(row.assignee).split(/[,;|]/).length-1)+' phối hợp':''):row.assignee||'Chưa giao'} · {row.department||'Chưa chọn bộ phận'}</span><small className="task-assignment">Người giao việc: {row.assigner||'—'}</small>{row.performerCount>1&&<small>{row.received}/{row.performerCount} đã nhận việc</small>}<h3>{row.title||'Chưa có tiêu đề'}</h3><WorkMessage kind="task" source={row.sourceId}/>{(row.workType||row['Loại công việc'])&&<span className="task-work-type-badge">{taskWorkType(row.workType||row['Loại công việc'])}</span>}</div><div className="badge-stack"><Badge value={row.status}/>{row.evalStatus&&<Badge value={row.evalStatus}/>}</div></div><div className="task-description"><b>Nội dung / Mô tả</b><p>{row.description||'—'}</p></div></>;}
function EmployeeWorkView({reminders,layout}:{reminders:boolean;layout:'list'|'board'}){
 const {rows,names,open,ready,error,team}=useWorkFeed();
 const [person,setPerson]=useState('');
 const [query,setQuery]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState('');
 const [selectedCard,setSelectedCard]=useState('total');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
 const matched=rows.filter(({item})=>item.kind===(reminders?'reminder':'task')&&(!person||item.performers.includes(person))).map(({item})=>({
  daily:item.daily,id:item.id,sourceId:item.source_row,title:item.title,description:item.note||'',endDate:item.due||'',deadline:item.deadline,lead:item.lead,received:(item.received_by||[]).filter(id=>item.performers.includes(id)).length,performerCount:item.performers.length,status:item.status,
  assignee:item.performers.map(id=>names[id]||'Thành viên').join(', '),assigner:names[item.owner_id]||'',
 })).filter(r=>normalize([r.title,r.description].join(' ')).includes(normalize(query))&&(!from||r.endDate>=from)&&(!to||!!r.endDate&&r.endDate<=to));
 const items=matched.filter(row=>reminders?reminderMatches(row,selectedCard,today):summaryMatches(row,selectedCard as SummaryKey,today));
 return <div className="module-stack"><div className="panel-card"><div className="reminder-filter-bar"><label>Từ ngày<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Đến ngày<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>{team&&<label>Người thực hiện<select value={person} onChange={e=>setPerson(e.target.value)}><option value="">Tất cả trong phạm vi</option>{[...new Set(rows.flatMap(r=>r.item.performers))].map(id=><option key={id} value={id}>{names[id]||'Thành viên'}</option>)}</select></label>}<label>Tìm tiêu đề hoặc nội dung<input value={query} onChange={e=>setQuery(e.target.value)}/></label><button className="filter-reset" onClick={()=>{setQuery('');setFrom('');setTo('');setPerson('');setSelectedCard('total');}}>XÓA BỘ LỌC</button></div></div>
 {error&&<div className="error-box">{error}</div>}{!ready&&!error&&<p>Đang tải tác vụ…</p>}{ready&&(reminders?<ReminderSummaryCards rows={matched} includeDaily={false} selected={selectedCard} onSelect={setSelectedCard} today={today}/>:<TaskSummaryCards employee rows={matched} value={selectedCard as SummaryKey} onSelect={setSelectedCard}/>)}
 {layout==='board'?<TaskDeadlineBoard variant={reminders?'reminders':'tasks'} rows={reminders?items.map(r=>({...r,description:''})):items} onEdit={r=>r.id&&open(r.id)}/>:reminders?<FoldList115 heading="Danh sách nhắc việc" kind="reminder" rows={items} render={r=><><h3>{r.title}</h3><p>Người nhắc · {r.assigner} · {r.status}</p><Readable115 value={r.description}/><div className="fold115-actions"><WorkMessage kind="reminder" source={r.sourceId}/><button className="edit-btn" onClick={()=>open(r.id)}>MỞ TÁC VỤ</button></div></>}/>:<div className="task-list">{items.map(r=><article className="task-card" key={r.id}><TaskCardHeading row={r}/><div className="task-meta"><span><b>Đến ngày</b>{formatDate(r.endDate)}</span></div><div className="card-actions"><button className="edit-btn" onClick={()=>open(r.id)}>MỞ TÁC VỤ</button></div></article>)}</div>}</div>;
}
function SummaryStrip({items,value,select,label,action,note}:{items:{key:string;label:string;count:number;color:string}[];value:string;select:(key:string)=>void;label:string;action?:React.ReactNode;note?:string}){
 return <section className="work-summary" aria-label={label}>
  {(action||note)&&<div className="work-summary-tools"><small>{note}</small>{action}</div>}
  <div className="work-metrics" role="group" aria-label={label}>{items.map(item=>
   <button key={item.key} type="button" aria-pressed={value===item.key} style={{borderTopColor:item.color,'--accent':item.color} as React.CSSProperties} onClick={()=>select(item.key===value?items[0].key:item.key)}>
    <span>{item.label}</span><b>{item.count}</b>
   </button>)}</div>
 </section>
}
function QuickPreview({module,rows,choose}:{module:string;rows:AnyRecord[];choose?:(r:AnyRecord)=>void}){
 const [open,setOpen]=useState(false)
 if(!rows.length)return null
 return <details className="work-preview" onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>Xem nhanh và tìm trong danh sách</summary>
  {open&&<Explorer module={module} rows={rows} choose={choose} compact/>}
 </details>
}
function ConfigPanel(){
 const [index,set]=useState(0)
 const settings=[
  ['Đường link báo cáo',DynamicSettings,'Báo cáo'],
  ['Mẫu báo cáo',ReportTemplates,''],
  ['Phiếu giám sát',QuotaSettings115,'Giám sát'],
  ['Ma trận giám sát',MatrixSettings,''],
  ['Tên đơn vị và logo',GeneralSettings,'Giao diện'],
  ['Thanh điều hướng',MenuSettings,''],
  ['Mật khẩu',PasswordSettings,'Hệ thống'],
  ['Cảnh báo CPU',CpuSettings,'']
 ] as const
 const Active=settings[index][1]
 return <div className="config-grid"><nav className="config-nav" aria-label="Nhóm cài đặt">{settings.map(([label,,group],i)=><div key={label}>{group&&<small>{group}</small>}<button type="button" aria-pressed={index===i} onClick={()=>set(i)}>{label}</button></div>)}</nav><div className="config-body"><Active/></div></div>
}
function Explorer({module,rows,choose,compact=false}:{compact?:boolean;module:string;rows:AnyRecord[];choose?:(r:AnyRecord)=>void}){
 const [q,search]=useState(''),[tab,filter]=useState(''),[count,more]=useState(6)
 const today=new Date(Date.now()+25200000).toISOString().slice(0,10)
 const staff=module==='staff',plans=module==='plans',kpi=module==='kpi',checks=module==='checklists',issue=module==='violations',rem=module==='reminders'
 const label=staff?'Hồ sơ và hợp đồng':plans?'Tiến độ kế hoạch':kpi?'Phân tích điểm cá nhân':checks?'Kết quả giám sát':issue?'Theo dõi khắc phục':rem?'Lịch nhắc việc':'Ưu tiên xử lý'
 const list=useMemo(()=>rows.map(r=>{
  const date=text(staff?r.contractEndDate:plans?r.toDate:rem?r.deadline||r.date:issue||checks?r.date:r.endDate)
  const title=text(staff||kpi?r.name:plans?r.content:checks?r.formName:issue?r.errorName:r.title)
  const state=text(staff?r.contractAlert||r.status:kpi?r.rank||r.ranking:checks?Number(r.fail)>0?'Có lỗi':'Không ghi nhận lỗi':r.status)||'Chưa phân loại'
  const unit=text(r.department)
  const person=text(r.owner||r.assignee||r.person)
  const late=staff?!!r.contractAlert:!issue&&!checks&&!kpi&&!!date&&date<today&&!isWorkEnded(state)
  const group=staff?r.contractAlert?'Cần rà soát':'Hồ sơ khác':plans?r.type:rem&&r.daily?'Nhắc hằng ngày':late?'Quá hạn':date===today&&!issue&&!checks&&!isWorkEnded(state)?'Hôm nay':state
  return {r,date,title,state,unit,person,late,group:text(group)||'Khác'}
 }).sort((a,b)=>kpi?Number(a.r.total)-Number(b.r.total):Number(b.late)-Number(a.late)||(issue||checks?b.date.localeCompare(a.date):(a.date||'9999').localeCompare(b.date||'9999'))),[rows,module,today])
 const groups=new Map<string,number>()
 list.forEach(x=>groups.set(x.group,(groups.get(x.group)||0)+1))
 const visible=list.filter(x=>(!tab||tab===x.group)&&normalize([x.r.id,x.title,x.person,x.unit,x.r.position,x.state].join(' ')).includes(normalize(q)))
 if(!list.length)return null
 return <section className="scope-board"><div className="scope-tabs"><h3>{label}</h3><input aria-label={'Tìm trong '+label} placeholder="Tìm nhanh trong kết quả…" type="search" value={q} onChange={e=>{search(e.target.value);more(6)}}/></div>
 {!compact&&<div className="scope-tabs">{[['',list.length],...groups.entries()].map(([g,n])=><button key={String(g)} aria-pressed={tab===g} onClick={()=>{filter(String(g));more(6)}}>{g||'Tất cả'} · {n}</button>)}</div>}
 {!visible.length&&<p>Không có kết quả phù hợp.</p>}
 <div className="scope-cards">{visible.slice(0,count).map(({r,title,unit,state,late,date,person},i)=><article className={late?'late':''} key={String(r.id||r.row_no)+'-'+i}>
 <small>{unit||r.type||r.id} {date?' · '+formatDate(date):''}</small><h3>{title||r.id}</h3>
 <span className="scope-tag">{state}</span>
 {staff?<><p>{r.position} · {r.id}</p><p>Hợp đồng · {r.contractEndDate?formatDate(r.contractEndDate):'Chưa có ngày hết hạn'}</p><p>Phép còn lại · {r.leaveRemaining??'—'} ngày</p></>:kpi?<><h3>{r.total} điểm</h3><progress max={Math.max(105,Number(r.total)||0)} value={Math.max(0,Number(r.total)||0)}/><p>Giao việc {r.taskScore} · Giám sát {r.checklistScore} · Vi phạm {r.violationScore}</p>
 <details><summary>Chi tiết tính điểm</summary>{Array.isArray(r.details)&&r.details.map((v:unknown,j:number)=><p key={j}>{typeof v==='string'?v:''}</p>)}</details></>:<><p>{person||'Chưa phân công'}</p>{checks&&<p>Đạt {r.pass}/{r.applied} · Không đạt {r.fail} · KAD {r.na}</p>}{issue&&<p>{r.level} · Điểm trừ {Math.abs(Number(r.points)||0)}</p>}{plans&&<p>{formatDate(r.fromDate)} – {formatDate(r.toDate)}</p>}</>}
 {choose&&<button onClick={()=>choose(r)}>{checks||issue?'Xem chi tiết':'Mở hồ sơ'}</button>}</article>)}</div>
 {visible.length>count&&<button onClick={()=>more(count+12)}>Xem thêm · {visible.length-count}</button>}
 </section>
}

function ModuleScreen({onReportApply,editor,editorKind,initialReminder,manager,module,payload,loading,error,filters,managerFilter,setFilter,departments,staffNames,onReset,onCreate,onCreateChecklist,onCreateReminder,onCreateError,onCreateForm,onCreateCriterion,onCreateFeedback,onCreateRule,onEdit,onRemove,onPlanAction,onInline,onOpenAlert,onReadAlert,onReadAlertBusyKey,onDismissAlert,dismissedAlertKeys,onFilterManager,onBack,onToggleDaily,onReload}:{onReportApply:(next:AnyRecord)=>void;editor:React.ReactNode;editorKind:string;initialReminder:boolean;manager:boolean;module:MainModule;payload:AnyRecord;loading:boolean;error:string;filters:AnyRecord;managerFilter?:string;setFilter:(key:string,value:any)=>void;departments:string[];staffNames:string[];onReset:()=>void;onCreate:()=>void;onCreateChecklist:(formCode?:string)=>void;onCreateReminder:()=>void;onCreateError:()=>void;onCreateForm:()=>void;onCreateCriterion:()=>void;onCreateFeedback:()=>void;onCreateRule:()=>void;onEdit:(row:AnyRecord)=>void;onRemove:(row:AnyRecord)=>void;onPlanAction:(op:string,row:AnyRecord)=>void;onInline:(body:AnyRecord)=>void;onOpenAlert:(alert:AnyRecord)=>void;onReadAlert:(alert:AnyRecord,read?:boolean)=>void;onReadAlertBusyKey?:string;onDismissAlert:(alert:AnyRecord)=>void;dismissedAlertKeys:string[];onFilterManager:(managerName:string)=>void;onBack:()=>void;onToggleDaily:(row:AnyRecord,daily:boolean)=>void;onReload:()=>void}){
 const [mode,switchMode]=useState('overview')
 const[taskLayout,setTaskLayout]=useState<TaskLayout>('list');
 const[taskArea,setTaskArea]=useState<'tasks'|'reminders'>(initialReminder?'reminders':'tasks');
 if(module==='settings')return <main><div className="module-toolbar"><h2>Cài đặt hệ thống</h2></div><section className="content-shell"><ConfigPanel/></section></main>;
 if(module==='reports')return <main><section className="content-shell">
  <ScriptReportsView mode={mode} payload={payload} requestedScope={reportScopeKey(filters.department,filters.person)} onCreate={onCreate} onEdit={onEdit} onRemove={onRemove} onInline={onInline}
   loading={loading} error={error} filterBar={<ReportFilters mode={mode} switchMode={switchMode}
    current={{from:filters.from,to:filters.to,department:filters.department,person:filters.person,reportSection:filters.reportSection}}
    fixedDepartment={payload.fixedDepartment} selectedDepartment={payload.scope==='department'||payload.scope==='self'?payload.selectedDepartment:undefined} fixedPerson={payload.fixedPerson}
    busy={loading} apply={onReportApply} departments={departments} defaults={REPORT_DEFAULT_SECTION_IDS}
    sectionPicker={(ids,change)=><ReportSectionPicker value={ids} onChange={change}/>}
    personPicker={(value,department,change)=><SmartStaffPicker staff={recordArray(payload.staff)} department={department} value={value} onChange={change} placeholder="Tất cả nhân viên" showPosition/>}
   />}/>
 </section></main>;
 const title=titles[module];const filterPayload={...filters,fixedDepartment:payload.fixedDepartment,selectedDepartment:payload.selectedDepartment,fixedPerson:payload.fixedPerson,optionsPriorities:payload.options?.priorities||[],optionsStatuses:payload.options?.statuses||[],optionsApprovalStatuses:payload.options?.approvalStatuses||[],optionsViolationStatuses:payload.options?.violationStatuses||[],optionsAlertLevels:payload.options?.alertLevels||[],optionsReadStatuses:payload.options?.readStatuses||['unread','read','all'],optionsForms:payload.forms||[],optionsPlanStatuses:payload.options?.statuses||[]};const filterPendingApproval=()=>{setFilter('approvalStatus','CHỜ PHÊ DUYỆT');};return <main data-screen={module}><div className="module-toolbar"><h2>{title}</h2>{module==='tasks'&&<div className="task-layout-switch" role="group" aria-label="Kiểu xem giao việc"><button type="button" aria-pressed={taskLayout==='list'} onClick={()=>setTaskLayout('list')}><LayoutList size={16}/> Danh sách</button><button type="button" aria-pressed={taskLayout==='board'} onClick={()=>setTaskLayout('board')}><Columns3 size={16}/> Bảng thời hạn</button>{(['Kanban','Lịch','Tiến độ'] as const).map(v=><button key={v} aria-pressed={taskLayout===v} onClick={()=>setTaskLayout(v)}>{v}</button>)}</div>}</div><WorkArea kind={module==='tasks'?'task':module==='reminders'?'reminder':undefined}><section className="content-shell">{editorKind===(module==='reminders'?'reminders':'tasks')&&editor}{module==='reminders'?<>{error&&<div className="error-box">{error}</div>}{loading&&<div className="panel-card" role="status">Đang tải nhắc việc...</div>}<ReminderPanel from={filters.from||''} to={filters.to||''} onDates={(from,to)=>{setFilter('from',from);setFilter('to',to);}} rows={recordArray(payload.rows)} staff={recordArray(payload.staff)} statuses={payload.options?.statuses||['CHƯA THỰC HIỆN','ĐANG THỰC HIỆN','ĐÃ XONG']} onCreate={onCreateReminder} onEdit={onEdit} onRemove={onRemove} onToggleDaily={onToggleDaily}/></>:<><div><FilterBar module={module} filters={filterPayload} setFilter={setFilter} departments={departments} staffNames={staffNames} staff={(payload.staff||[]) as AnyRecord[]} managerStaff={(payload.managerStaff||[]) as AnyRecord[]} onReset={onReset} onReload={onReload}/>{error&&<div className="error-box">{error}</div>}{loading&&<div className="panel-card" role="status"><p>Đang tải dữ liệu...</p></div>}{<View taskLayout={taskLayout} key={module} onReminderDates={(from,to)=>{setFilter('from',from);setFilter('to',to);}} module={module} payload={payload} filters={filters} managerFilter={managerFilter} onCreate={onCreate} onCreateChecklist={onCreateChecklist} onCreateReminder={onCreateReminder} onCreateError={onCreateError} onCreateForm={onCreateForm} onCreateCriterion={onCreateCriterion} onCreateFeedback={onCreateFeedback} onCreateRule={onCreateRule} onEdit={onEdit} onRemove={onRemove} onPlanAction={onPlanAction} onInline={onInline} onOpenAlert={onOpenAlert} onReadAlert={onReadAlert} onReadAlertBusyKey={onReadAlertBusyKey} onDismissAlert={onDismissAlert} dismissedAlertKeys={dismissedAlertKeys} onFilterManager={onFilterManager} onFilterApproval={filterPendingApproval} onToggleDaily={onToggleDaily} onReload={onReload}/>}</div></>}</section></WorkArea></main>;
}

function ChecklistReview({row,details,onClose}:{row:AnyRecord;details:AnyRecord[];onClose:()=>void}){
 const formDetails=details.filter(x=>sameValue(x.formId,row.id));
 return <div className="panel-card checklist-review-panel"><div className="toolbar-line"><div><h3>XEM LẠI PHIẾU GIÁM SÁT</h3><p className="muted">Toàn bộ nội dung của phiếu đã chọn, không thay đổi dữ liệu.</p></div><button type="button" className="filter-reset" onClick={onClose}>ĐÓNG</button></div><div className="checklist-review-meta"><div><small>Ngày giám sát</small><b>{formatDate(row.date)}</b></div><div><small>Phiếu</small><b>{row.formCode||'—'} · {row.formName||'—'}</b></div><div><small>Nhân viên</small><b>{row.person||'—'} {row.staffId?`(${row.staffId})`:''}</b></div><div><small>Bộ phận</small><b>{row.department||'—'}</b></div><div><small>Người giám sát</small><b>{row.supervisor||'—'}</b></div><div><small>Khu vực / Ca</small><b>{[row.area,row.shift].filter(Boolean).join(' · ')||'—'}</b></div><div><small>Tỷ lệ / Xếp loại</small><b>{row.percentRate??row.rate??0}% · {row.percentRank||'—'}</b></div><div><small>Điểm KPI</small><b>{row.percentKpi??row.kpi??0}</b></div></div><div className="checklist-review-note"><b>Ghi chú chung:</b> {row.note||'—'}<span className="checklist-review-evidence"><b>Ảnh:</b> <ReportEvidence value={row.imageName} legacyId={row.id} kind="image" emptyLabel="Chưa có"/> <b>Tài liệu:</b> <ReportEvidence value={row.documentName} legacyId={row.id} kind="document" emptyLabel="Chưa có"/></span></div><div className="table-wrap checklist-review-table"><table><thead><tr><th>STT</th><th>Nhóm</th><th>Nội dung</th><th>Nội dung chi tiết</th><th>Kết quả</th><th>Ghi chú</th><th>Ảnh lỗi</th><th>Ảnh khắc phục</th></tr></thead><tbody>{formDetails.length?formDetails.sort((a,b)=>Number(a.order||0)-Number(b.order||0)).map((item,index)=><tr key={item.row_no||item.criterionId||index}><td>{item.order||index+1}</td><td>{item.group||'—'}</td><td>{item.content||'—'}</td><td>{item.detail||'—'}</td><td><Badge value={item.result}/></td><td>{item.note||'—'}</td><td><ReportEvidence value={item.imageRef} legacyId={`${row.id}:${item.criterionId||'criterion'}`} kind="image" emptyLabel="Chưa có"/></td><td><ReportEvidence value={item.correctiveImageRef} legacyId={`${row.id}:${item.criterionId||'criterion'}:fix`} kind="image" emptyLabel="Chưa có"/></td></tr>):<tr><td colSpan={8} className="empty-cell">Không tìm thấy chi tiết của phiếu này.</td></tr>}</tbody></table></div></div>;
}

function sameValue(a:any,b:any){return normalize(a)===normalize(b);}

function ChecklistFormDetail({form,criteria,config,onClose,onUse}:{form:AnyRecord;criteria:AnyRecord[];config?:AnyRecord;onClose:()=>void;onUse:()=>void}){
 const formDetails=criteria.filter(x=>sameValue(x.formCode,form.code)).sort((a,b)=>Number(a.order||0)-Number(b.order||0));
 const scoreConfig=normalizeChecklistConfig(config,form.code);
 return <div className="panel-card checklist-definition-detail"><div className="toolbar-line"><div><h3>CHI TIẾT MẪU PHIẾU</h3><p className="muted">Đang mở theo mã phiếu: <b>{text(form.code)||'—'}</b>. Chi tiết chỉ xuất hiện sau khi chọn một mẫu.</p></div><div className="card-actions"><button type="button" className="add-btn" onClick={onUse}>CHỌN PHIẾU NÀY ĐỂ CHẤM</button><button type="button" className="filter-reset" onClick={onClose}>ĐÓNG CHI TIẾT</button></div></div><div className="checklist-definition-meta"><div><small>Mã phiếu</small><b>{text(form.code)||'—'}</b></div><div><small>Tên phiếu</small><b>{form.name||'—'}</b></div><div><small>Bộ phận</small><b>{form.department||'—'}</b></div><div><small>Số tiêu chí</small><b>{formDetails.length||form.criteriaCount||0}</b></div><div className="wide"><small>Mô tả</small><b>{form.description||'—'}</b></div><div><small>Trạng thái</small><Badge value={form.status||'Hoạt động'}/></div></div><ChecklistScoringConfigSummary config={scoreConfig}/><div className="table-wrap checklist-definition-table"><table><thead><tr><th>STT</th><th>NHÓM</th><th>NỘI DUNG</th><th>NỘI DUNG CHI TIẾT</th><th>CHO PHÉP ẢNH</th><th>TRẠNG THÁI</th></tr></thead><tbody>{formDetails.length?formDetails.map((item,index)=><tr key={item.row_no||item.id||index}><td>{item.order||index+1}</td><td>{item.group||'—'}</td><td>{item.content||'—'}</td><td>{item.detail||'—'}</td><td>{item.allowImage||'Có'}</td><td><Badge value={item.status||'Hoạt động'}/></td></tr>):<tr><td colSpan={6} className="empty-cell">Mẫu phiếu này chưa có tiêu chí trong DM_BANGKIEM.</td></tr>}</tbody></table></div></div>;
}
function defaultChecklistConfig(formCode:any):AnyRecord{return {row_no:0,formCode:text(formCode),thresholdA:95,thresholdB:90,thresholdC:80,labelA:'A',labelB:'B',labelC:'C',labelBelow:'CHƯA ĐẠT',useCustomKpi:false,kpiBands:[{from:98,points:5},{from:95,points:3},{from:90,points:0},{from:85,points:-2},{from:80,points:-4}],kpiBelow:-5,status:'Hoạt động'};}
function checklistConfigNumber(value:any,fallback:number){const number=Number(value);return text(value)===''||!Number.isFinite(number)?fallback:number;}
function normalizeChecklistConfig(value:any,formCode:any=''):AnyRecord{const source=value&&typeof value==='object'?value:{};const defaults=defaultChecklistConfig(formCode);const sourceBands=Array.isArray(source.kpiBands)?source.kpiBands:[];const kpiBands=defaults.kpiBands.map((fallback:AnyRecord,index:number)=>{const band=sourceBands[index]||{};return {from:checklistConfigNumber(band.from,fallback.from),points:checklistConfigNumber(band.points,fallback.points)};});return {...defaults,...source,formCode:text(source.formCode)||text(formCode),thresholdA:checklistConfigNumber(source.thresholdA,defaults.thresholdA),thresholdB:checklistConfigNumber(source.thresholdB,defaults.thresholdB),thresholdC:checklistConfigNumber(source.thresholdC,defaults.thresholdC),kpiBelow:checklistConfigNumber(source.kpiBelow,defaults.kpiBelow),useCustomKpi:enabledFlag(source.useCustomKpi),kpiBands};}
function ChecklistScoringConfigSummary({config}:{config?:AnyRecord}){const value=normalizeChecklistConfig(config,config?.formCode);const bands=value.kpiBands.map((band:AnyRecord,index:number)=>'Mức '+(index+1)+': từ '+band.from+'% = '+band.points+' điểm').join(' · ');return <section className="checklist-score-config-summary"><div className="toolbar-line"><div><b>CẤU HÌNH CHẤM ĐIỂM / KPI THEO PHIẾU</b><small>Áp dụng riêng cho mã phiếu: {value.formCode||'Chưa đặt mã phiếu'}</small></div><Badge value={value.useCustomKpi?'KPI RIÊNG':'KPI MẶC ĐỊNH'}/></div><div className="checklist-score-config-grid"><div><small>Ngưỡng A / B / C</small><b>{value.thresholdA}% / {value.thresholdB}% / {value.thresholdC}%</b></div><div><small>Xếp loại</small><b>{[value.labelA,value.labelB,value.labelC,value.labelBelow].filter(Boolean).join(' · ')}</b></div><div className="wide"><small>Quy đổi KPI</small><b>{bands} · Dưới mức 5: {value.kpiBelow} điểm</b></div></div></section>;}
function ChecklistScoringConfigFields({value,onChange,disabled=false}:{value:AnyRecord;onChange:(value:AnyRecord)=>void;disabled?:boolean}){const config=value;const update=(key:string,next:any)=>onChange({...config,[key]:next});const updateBand=(index:number,key:string,next:any)=>onChange({...config,kpiBands:config.kpiBands.map((band:AnyRecord,position:number)=>position===index?{...band,[key]:next}:band)});return <section className="checklist-score-config-editor"><div className="toolbar-line"><div><h4>CẤU HÌNH CHẤM ĐIỂM / KPI THEO PHIẾU</h4><small>Cấu hình này chỉ áp dụng cho mẫu phiếu đang tạo hoặc sửa.</small></div><Badge value={config.useCustomKpi?'KPI RIÊNG':'KPI MẶC ĐỊNH'}/></div><div className="checklist-score-config-grid"><label>Ngưỡng A (%)<input type="number" value={config.thresholdA} disabled={disabled} onChange={e=>update('thresholdA',e.target.value)}/></label><label>Ngưỡng B (%)<input type="number" value={config.thresholdB} disabled={disabled} onChange={e=>update('thresholdB',e.target.value)}/></label><label>Ngưỡng C (%)<input type="number" value={config.thresholdC} disabled={disabled} onChange={e=>update('thresholdC',e.target.value)}/></label><label>Tên mức A<input value={config.labelA} disabled={disabled} onChange={e=>update('labelA',e.target.value)}/></label><label>Tên mức B<input value={config.labelB} disabled={disabled} onChange={e=>update('labelB',e.target.value)}/></label><label>Tên mức C<input value={config.labelC} disabled={disabled} onChange={e=>update('labelC',e.target.value)}/></label><label>Tên dưới mức C<input value={config.labelBelow} disabled={disabled} onChange={e=>update('labelBelow',e.target.value)}/></label><label>Dùng KPI riêng<select value={config.useCustomKpi?'Có':'Không'} disabled={disabled} onChange={e=>update('useCustomKpi',e.target.value==='Có')}><option>Có</option><option>Không</option></select></label></div><div className="checklist-kpi-band-grid">{config.kpiBands.map((band:AnyRecord,index:number)=><div className="checklist-kpi-band" key={index}><b>KPI mức {index+1}</b><label>Từ (%)<input type="number" value={band.from} disabled={disabled} onChange={e=>updateBand(index,'from',e.target.value)}/></label><label>Điểm<input type="number" value={band.points} disabled={disabled} onChange={e=>updateBand(index,'points',e.target.value)}/></label></div>)}<label>KPI dưới mức 5<input type="number" value={config.kpiBelow} disabled={disabled} onChange={e=>update('kpiBelow',e.target.value)}/></label></div></section>;}

function ChecklistFormEditDetail({form,criteria,departments,config,onClose,onSaved}:{form:AnyRecord;criteria:AnyRecord[];departments:string[];config?:AnyRecord;onClose:()=>void;onSaved:()=>void}){
 const [draft,setDraft]=useState<AnyRecord>({...form});
 const [items,setItems]=useState<AnyRecord[]>(()=>criteria.filter(x=>sameValue(x.formCode,form.code)).sort((a,b)=>Number(a.order||0)-Number(b.order||0)).map(x=>({...x})));
 const [scoreConfig,setScoreConfig]=useState<AnyRecord>(()=>normalizeChecklistConfig(config||form.__config,form.code));
 const [saving,setSaving]=useState(false);const [error,setError]=useState('');
 const changeItem=(index:number,key:string,value:any)=>setItems(current=>current.map((item,position)=>position===index?{...item,[key]:value}:item));
 const addItem=()=>setItems(current=>[...current,{id:'BK'+Date.now()+current.length,formCode:draft.code,department:draft.department,group:'Chung',order:current.length+1,content:'',detail:'',allowImage:'Có',status:'Hoạt động'}]);
 function validScoring(){
  const fields=[scoreConfig.thresholdA,scoreConfig.thresholdB,scoreConfig.thresholdC,scoreConfig.kpiBelow,...scoreConfig.kpiBands.flatMap((band:AnyRecord)=>[band.from,band.points])]
  if(fields.some(v=>text(v)===''||!Number.isFinite(Number(v)))){setError('Vui lòng nhập đủ các ngưỡng và điểm KPI.');return false}
  return true
 }
 async function saveScoring(){
   const configResponse=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'checklistConfig',op:'save',row_no:scoreConfig.row_no||config?.row_no||form.__config?.row_no,formCode:draft.code,thresholdA:scoreConfig.thresholdA,thresholdB:scoreConfig.thresholdB,thresholdC:scoreConfig.thresholdC,labelA:scoreConfig.labelA,labelB:scoreConfig.labelB,labelC:scoreConfig.labelC,labelBelow:scoreConfig.labelBelow,useCustomKpi:scoreConfig.useCustomKpi,kpiBands:scoreConfig.kpiBands,kpiBelow:scoreConfig.kpiBelow,status:scoreConfig.status||'Hoạt động'})});
   const configResult=await configResponse.json();if(!configResponse.ok||!configResult.ok)throw new Error(configResult.error||'Không lưu được cấu hình chấm điểm/KPI theo phiếu.');
 }
 async function saveScoringOnly(){
  if(saving||!form.row_no||!text(form.code)||draft.code!==form.code||!validScoring())return
  const initialItems=criteria.filter(x=>sameValue(x.formCode,form.code)).sort((a,b)=>Number(a.order||0)-Number(b.order||0))
  if((JSON.stringify(form)!==JSON.stringify(draft)||JSON.stringify(items)!==JSON.stringify(initialItems))&&!window.confirm('Bạn cũng đã sửa mẫu hoặc tiêu chí. Chỉ lưu KPI và bỏ các thay đổi khác?'))return
  setSaving(true);setError('')
  try{
   await saveScoring()
   onSaved()
  }catch(error){setError(error instanceof Error?error.message:'Không lưu được cấu hình KPI.')}finally{setSaving(false)}
 }
 async function save(){
  if(!validScoring())return
  if(draft.quota&&(!/^[1-9]\d{0,5}$/.test(String(draft.quota))||!draft.department)){setError('Chọn bộ phận và nhập từ 1 đến 999999 phiếu.');return}
  if(!text(draft.code)||!text(draft.name)){setError('Mã phiếu và tên phiếu không được để trống.');return;}
  if(items.some(item=>!text(item.content))){setError('Mỗi tiêu chí phải có nội dung.');return;}
  setSaving(true);setError('');
  try{
   const formResponse=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'checklistForm',op:'save',row_no:form.row_no,quota:draft.quota??'',cycle:draft.cycle||'Tháng',since:draft.since||'',code:draft.code,name:draft.name,department:draft.department,description:draft.description,status:draft.status})});
   const formResult=await formResponse.json();if(!formResponse.ok||!formResult.ok)throw new Error(formResult.error||'Không lưu được thông tin mẫu phiếu.');
   for(const [index,item] of items.entries()){
    const response=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'checklistCriterion',op:'save',row_no:item.row_no,id:item.id||'BK'+Date.now()+index,formCode:draft.code,department:draft.department,group:item.group,content:item.content,detail:item.detail,order:item.order||index+1,allowImage:item.allowImage||'Có',status:item.status||'Hoạt động'})});
    const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Không lưu được tiêu chí số '+(index+1)+'.');
   }
   await saveScoring();
   onSaved();
  }catch(error){setError(error instanceof Error?error.message:'Không lưu được mẫu phiếu.');}finally{setSaving(false);}
 }
 return <div className="panel-card checklist-definition-editor"><div className="toolbar-line"><div><h3>{form.row_no?'SỬA':'TẠO'} CHI TIẾT PHIẾU GIÁM SÁT</h3><p className="muted">{form.row_no?'Mã phiếu là khóa liên kết với lịch sử chấm, vì vậy không đổi mã khi đã có dữ liệu.':'Nhập thông tin mẫu phiếu, cấu hình KPI và toàn bộ tiêu chí ngay trong màn hình chi tiết này.'}</p></div><div className="card-actions"><button type="button" className="filter-reset" onClick={onClose} disabled={saving}>ĐÓNG</button><button type="button" className="save-btn" onClick={save} disabled={saving}>{saving?'ĐANG LƯU...':'LƯU PHIẾU, KPI VÀ TIÊU CHÍ'}</button></div></div>{error&&<div className="error-box">{error}</div>}<div className="checklist-editor-fields"><label>Mã phiếu<input value={text(draft.code)} readOnly={Boolean(form.row_no)} onChange={e=>setDraft(x=>({...x,code:e.target.value}))} required/></label><label>Tên phiếu<input value={text(draft.name)} onChange={e=>setDraft(x=>({...x,name:e.target.value}))} required/></label><label>Bộ phận{form.row_no?<input readOnly value={text(form.department)||"Chưa gắn bộ phận"} title="Giữ nguyên bộ phận gốc của mẫu phiếu"/>:<select value={text(draft.department)} onChange={e=>setDraft(x=>({...x,department:e.target.value}))}><option value="">Chọn bộ phận</option>{departments.map(item=><option key={item}>{item}</option>)}</select>}</label><label>Trạng thái<select value={text(draft.status)||'Hoạt động'} onChange={e=>setDraft(x=>({...x,status:e.target.value}))}><option>Hoạt động</option><option>Tạm ngưng</option></select></label><label className="wide">Mô tả<textarea rows={3} value={text(draft.description)} onChange={e=>setDraft(x=>({...x,description:e.target.value}))}/></label></div><fieldset disabled={saving} style={{border:'1px solid #90add680',borderRadius:14,padding:16,minWidth:0,margin:'16px 0'}}><legend><b>Chỉ tiêu phiếu giám sát</b></legend><div className="form-grid"><label>Số phiếu của bộ phận<input type="number" min="1" max="999999" step="1" placeholder="Chưa thiết lập" value={draft.quota??''} onChange={e=>setDraft({...draft,quota:e.target.value})}/></label><label>Chu kỳ<select value={draft.cycle||'Tháng'} onChange={e=>setDraft({...draft,cycle:e.target.value})}>{['Ngày','Tuần','Tháng','Quý','Năm'].map(x=><option key={x}>{x}</option>)}</select></label><label>Áp dụng từ<input type="date" value={draft.since||''} onChange={e=>setDraft({...draft,since:e.target.value})}/></label></div><small>Để trống số phiếu để bỏ chỉ tiêu. Kỳ đầu tính đủ chỉ tiêu kể từ ngày áp dụng. Chỉ tiêu số lượng độc lập với điểm KPI.</small></fieldset><ChecklistScoringConfigFields value={scoreConfig} onChange={setScoreConfig} disabled={saving}/>{!!form.row_no&&<div className="toolbar-line"><small>Chỉ lưu ngưỡng xếp loại và điểm KPI. Các thay đổi khác chưa lưu sẽ bị bỏ qua.</small><button type="button" className="save-btn" disabled={saving} onClick={saveScoringOnly}>CHỈ LƯU CẤU HÌNH KPI</button></div>}<div className="toolbar-line checklist-editor-criteria-head"><div><h4>DANH SÁCH TIÊU CHÍ CHI TIẾT</h4><small>{items.length} tiêu chí · chỉnh sửa trực tiếp trên từng dòng</small></div><button type="button" className="edit-btn" onClick={addItem} disabled={saving}>+ THÊM TIÊU CHÍ</button></div><div className="table-wrap checklist-definition-editor-table"><table><thead><tr><th>STT</th><th>NHÓM</th><th>NỘI DUNG (*)</th><th>NỘI DUNG CHI TIẾT</th><th>CHO PHÉP ẢNH</th><th>TRẠNG THÁI</th></tr></thead><tbody>{items.length?items.map((item,index)=><tr key={item.row_no||item.id||index}><td><input type="number" value={item.order||index+1} onChange={e=>changeItem(index,'order',e.target.value)}/></td><td><input value={text(item.group)} onChange={e=>changeItem(index,'group',e.target.value)}/></td><td><textarea rows={3} value={text(item.content)} onChange={e=>changeItem(index,'content',e.target.value)} required/></td><td><textarea rows={3} value={text(item.detail)} onChange={e=>changeItem(index,'detail',e.target.value)}/></td><td><select value={text(item.allowImage)||'Có'} onChange={e=>changeItem(index,'allowImage',e.target.value)}><option>Có</option><option>Không</option></select></td><td><select value={text(item.status)||'Hoạt động'} onChange={e=>changeItem(index,'status',e.target.value)}><option>Hoạt động</option><option>Tạm ngưng</option></select></td></tr>):<tr><td colSpan={6} className="empty-cell">Chưa có tiêu chí. Bấm “+ THÊM TIÊU CHÍ” để tạo.</td></tr>}</tbody></table></div></div>;
}
function ChecklistFormCatalog({forms,configs,onSelect,onEdit,onRemove,canEdit=true,canDelete=true}:{forms:AnyRecord[];configs:AnyRecord[];onSelect:(form:AnyRecord)=>void;onEdit:(form:AnyRecord)=>void;onRemove:(form:AnyRecord)=>void;canEdit?:boolean;canDelete?:boolean}){
 const configFor=(form:AnyRecord)=>configs.find(item=>sameValue(item.formCode,form.code))||null;
 return <div className="panel-card"><div className="toolbar-line"><div><h3>DANH MỤC MẪU PHIẾU</h3><p className="muted">Bấm vào <b>mã phiếu</b> hoặc <b>tên phiếu</b> để mở nội dung chi tiết. Mỗi mẫu phiếu có cấu hình chấm điểm/KPI riêng.</p></div><b>{forms.length} mẫu</b></div><div className="table-wrap checklist-form-catalog"><table><thead><tr><th>STT</th><th>MÃ PHIẾU</th><th>TÊN PHIẾU</th><th>BỘ PHẬN</th><th>SỐ TIÊU CHÍ</th><th>CẤU HÌNH CHẤM / KPI</th><th>TRẠNG THÁI</th><th>THAO TÁC</th></tr></thead><tbody>{forms.length?forms.map((form,index)=>{const config=configFor(form);return <tr key={(form.code||'form')+'-'+(form.row_no||form.legacy_id||index)}><td>{index+1}</td><td><button type="button" className="checklist-link-button" onClick={()=>onSelect(form)}>{form.code||'—'}</button></td><td><button type="button" className="checklist-link-button checklist-form-name" onClick={()=>onSelect(form)}>{form.name||'—'}</button></td><td>{form.department||'—'}</td><td>{form.criteriaCount||0}</td><td>{config?<span className="checklist-config-badge">{config.useCustomKpi?'KPI riêng':'KPI mặc định'} · A/B/C {config.thresholdA}/{config.thresholdB}/{config.thresholdC}</span>:<span className="report-evidence-empty">Chưa cấu hình</span>}</td><td><Badge value={form.status||'Hoạt động'}/></td><td className="actions-cell"><button type="button" className="edit-btn" onClick={()=>onSelect(form)}>XEM CHI TIẾT</button>{canEdit&&<button type="button" className="edit-btn" onClick={()=>onEdit({...form,__config:config||defaultChecklistConfig(form.code)})}>SỬA + CẤU HÌNH</button>}{canDelete&&<button type="button" className="danger" onClick={()=>onRemove({...form,__module:'checklistForm'})}>XÓA</button>}</td></tr>}) : <tr><td colSpan={8} className="empty-cell">Chưa có mẫu phiếu trong DM_PHIEU_GIAMSAT.</td></tr>}</tbody></table></div></div>;
}
function ChecklistRunStart({forms,criteria,configs,selectedFormCode,onSelect,onCreate,canCreate=true}:{forms:AnyRecord[];criteria:AnyRecord[];configs:AnyRecord[];selectedFormCode:string;onSelect:(code:string)=>void;onCreate:(formCode?:string)=>void;canCreate?:boolean}){
 const selected=forms.find(x=>sameValue(x.code,selectedFormCode));const selectedConfig=selected?configs.find(x=>sameValue(x.formCode,selected.code)):null;
 return <div className="panel-card checklist-run-start"><div className="toolbar-line"><div><h3>Chọn mẫu để chấm</h3><p className="muted">Chọn mã phiếu để xem đúng bộ tiêu chí và cấu hình KPI, sau đó mở phiếu để chấm.</p></div>{canCreate&&<button type="button" className="add-btn" onClick={()=>onCreate(selectedFormCode||undefined)}>+ CHẤM PHIẾU GIÁM SÁT</button>}</div><div className="checklist-run-select"><label>Phiếu giám sát<select value={selectedFormCode} onChange={e=>onSelect(e.target.value)}><option value="">-- Chọn mã phiếu --</option>{forms.map((form,index)=><option key={(form.code||'form')+'-'+(form.row_no||index)} value={form.code||''}>{form.code||'—'} - {form.name||'Chưa có tên'}</option>)}</select></label>{selected&&<div className="checklist-selected-form"><small>Đang chọn</small><b>{selected.code} · {selected.name}</b><span>{selected.department||'Chưa có bộ phận'} · {selected.criteriaCount||0} tiêu chí</span></div>}</div>{selected&&<ChecklistFormDetail form={selected} criteria={criteria} config={selectedConfig||undefined} onClose={()=>onSelect('')} onUse={()=>{if(canCreate)onCreate(selected.code)}}/>}</div>;
}
function ScriptChecklistView({payload,onCreateChecklist,onCreateForm,onCreateCriterion,onEdit,onRemove,onReload}:{payload:AnyRecord;onCreateChecklist:(formCode?:string)=>void;onCreateForm:()=>void;onCreateCriterion:()=>void;onEdit:(row:AnyRecord)=>void;onRemove:(row:AnyRecord)=>void;onReload:()=>void}){
 const summary=payload.summary||{},history=(payload.rows||[]) as AnyRecord[],configs=(payload.percentConfig||payload.scoring||[]) as AnyRecord[],forms=(payload.forms||[]) as AnyRecord[],criteria=(payload.criteria||[]) as AnyRecord[];
 const[selectedId,setSelectedId]=useState('');const[selectedFormCode,setSelectedFormCode]=useState('');const[editingForm,setEditingForm]=useState<AnyRecord|null>(null);const[creatingForm,setCreatingForm]=useState<AnyRecord|null>(null);const[tab,setTab]=useState<'run'|'create'|'history'>('run');
 const [page,setPage]=useState(0);
 const [reviewRow,setReviewRow]=useState<AnyRecord|null>(null);
 const [pending,setPending]=useState(false);
 const [failure,setFailure]=useState('');
 const [details,setDetails]=useState<AnyRecord[]>([]);
 const request=useRef<AbortController|null>(null);
 const pageCount=Math.max(1,Math.ceil(history.length/30));
 const current=Math.min(page,pageCount-1);
 const visibleHistory=history.slice(current*30,current*30+30);
 useEffect(()=>{
  setSelectedId('');setDetails([]);setFailure('');setPending(false);
  return ()=>{request.current?.abort()};
 },[payload]);
 useEffect(()=>{setPage(0)},[payload.checklistQuery]);
 async function openHistory(item:AnyRecord,edit=false){
  request.current?.abort();
  const controller=new AbortController();
  request.current=controller;
  setPending(true);setSelectedId('');setDetails([]);setFailure('');
  try{
   const query=new URLSearchParams(payload.checklistQuery||'');
   query.set('module','checklists');
   query.set('checklistRow',String(item.row_no));
   query.delete('checklistMode');
   const response=await fetch('/api/modules?'+query,{cache:'no-store',signal:controller.signal});
   const result=await response.json();
   if(controller.signal.aborted)return;
   if(!response.ok||!result.ok)throw Error(result.error||'Không tải được chi tiết phiếu.');
   const row=recordArray(result.rows).find(x=>x.row_no===item.row_no&&x.id===item.id);
   if(!row||result.canViewChecklistHistory===false)throw Error('Phiếu đã thay đổi hoặc ngoài quyền xem. Vui lòng tải lại.');
   const lines=recordArray(result.details).filter(d=>sameValue(d.formId,row.id));
   if(edit){
    if(result.canEditChecklist===false||result.canScore===false)throw Error('Chưa được cấp quyền sửa phiếu.');
    if(!lines.length&&Number(row.applied)>0)throw Error('Thiếu chi tiết phiếu. Vui lòng tải lại trước khi sửa.');
    onEdit({...row,__module:'checklists',staffName:row.person,details:lines.map(d=>({...d,criterionCode:d.criterionId,errorImage:d.data?.['Hình ảnh lỗi'],fixImage:d.data?.['Hình ảnh khắc phục']}))});
   }else{
    setSelectedId(String(row.id||row.legacy_id||row.row_no));
    setReviewRow(row);setDetails(lines);
    requestAnimationFrame(()=>document.querySelector('.checklist-review-panel')?.scrollIntoView({block:'start'}));
   }
  }catch(error){if(!controller.signal.aborted)setFailure(error instanceof Error?error.message:'Không tải được phiếu.')}
  finally{if(!controller.signal.aborted)setPending(false)}
 }
 const selected=selectedId?history.find(row=>sameValue(row.id,selectedId)||sameValue(row.legacy_id,selectedId)||sameValue(row.row_no,selectedId))||null:null;
 const selectedForm=selectedFormCode?forms.find(form=>sameValue(form.code,selectedFormCode))||null:null;
 const configFor=(form:AnyRecord)=>configs.find(item=>sameValue(item.formCode,form?.code))||null;
 const showTab=(next:'run'|'create'|'history')=>{setTab(next);if(next!=='history'){request.current?.abort();setPending(false);setSelectedId('');setFailure('');}};
 return <div className="module-stack checklist-space">
  <div className="summary-cards"><div><b>{summary.total||0}</b><span>Phiếu đã lưu</span></div><div><b>{summary.applied||0}</b><span>Tiêu chí áp dụng</span></div><div><b>{summary.pass||0}</b><span>Đạt</span></div><div><b>{summary.fail||0}</b><span>Không đạt</span></div><div><b>{summary.na||0}</b><span>Không áp dụng</span></div><div><b>{summary.applied?(summary.averagePercentRate??summary.averageRate??0)+'%':'—'}</b><span>Tỷ lệ đạt bình quân</span></div></div>
  <div className="checklist-tabs" role="tablist" aria-label="Khu vực bảng kiểm"><button type="button" role="tab" aria-selected={tab==='run'} className={tab==='run'?'active':''} onClick={()=>showTab('run')}>✓ CHẤM PHIẾU GIÁM SÁT</button>{(payload.canManageTemplates!==false||payload.canCreateTemplate!==false)&&<button type="button" role="tab" aria-selected={tab==='create'} className={tab==='create'?'active':''} onClick={()=>showTab('create')}>＋ TẠO / SỬA PHIẾU GIÁM SÁT</button>}{payload.canViewChecklistHistory!==false&&<button type="button" role="tab" aria-selected={tab==='history'} className={tab==='history'?'active':''} onClick={()=>showTab('history')}>LỊCH SỬ PHIẾU GIÁM SÁT</button>}</div>
  {tab==='run'&&<>{payload.canCreateChecklist===false&&<p role="status">Tài khoản chưa được cấp quyền thêm phiếu giám sát.</p>}<ChecklistRunStart forms={forms} criteria={criteria} configs={configs} selectedFormCode={selectedFormCode} onSelect={setSelectedFormCode} onCreate={onCreateChecklist} canCreate={payload.canCreateChecklist!==false}/><div className="panel-card checklist-run-note"><b>Luồng chấm phiếu:</b> chọn một mã phiếu ở trên hoặc vào tab <b>TẠO / SỬA PHIẾU GIÁM SÁT</b> để mở danh mục mẫu. Mỗi mẫu phiếu hiển thị cấu hình KPI riêng trước khi chấm.</div></>}
  {tab==='create'&&<><div className="panel-card toolbar-line"><div><b>Mẫu phiếu, tiêu chí và cách tính KPI</b><p className="muted">Tạo hoặc sửa mẫu phiếu trong cùng màn hình chi tiết; cấu hình chấm điểm/KPI được lưu riêng theo mã phiếu.</p></div><div className="card-actions">{payload.canCreateTemplate!==false&&<button className="add-btn" onClick={()=>setCreatingForm({code:'',name:'',department:'',description:'',status:'Hoạt động',__config:defaultChecklistConfig('')})}>+ THÊM MẪU PHIẾU</button>}{payload.canCreateTemplate!==false&&<button className="edit-btn" onClick={onCreateCriterion}>+ THÊM TIÊU CHÍ</button>}</div></div>{creatingForm&&<ChecklistFormEditDetail form={creatingForm} criteria={[]} config={creatingForm.__config} departments={[...new Set([...BASE_DEPARTMENTS,...(payload.departments||[])])].filter(Boolean).sort((a:string,b:string)=>a.localeCompare(b,'vi'))} onClose={()=>setCreatingForm(null)} onSaved={()=>{setCreatingForm(null);onReload();}}/>}<div className="panel-card"><div className="toolbar-line"><div><h3>CẤU HÌNH CHẤM ĐIỂM / KPI THEO TỪNG MẪU PHIẾU</h3><p className="muted">Mỗi mã phiếu có ngưỡng xếp loại và quy đổi KPI riêng. Bấm “SỬA + CẤU HÌNH” tại danh mục để cập nhật ngay mẫu tương ứng.</p></div></div><DataTable rows={configs} columns={['formCode','thresholdA','thresholdB','thresholdC','labelA','labelB','labelC','labelBelow','useCustomKpi','kpiBands','kpiBelow']} headers={['Mã phiếu','Ngưỡng A','Ngưỡng B','Ngưỡng C','Mức A','Mức B','Mức C','Dưới C','KPI riêng','Các mức KPI','KPI dưới ngưỡng']} actionRender={row=>{const form=forms.find(item=>sameValue(item.code,row.formCode));return form?payload.canManageTemplates!==false?<button type="button" className="edit-btn" onClick={()=>{setCreatingForm(null);setEditingForm({...form,__config:row});}}>SỬA CẤU HÌNH</button>:null:null}}/></div><ChecklistFormCatalog forms={forms} configs={configs} onSelect={form=>setSelectedFormCode(text(form.code))} onEdit={form=>{setCreatingForm(null);setEditingForm(form)}} onRemove={onRemove} canEdit={payload.canManageTemplates!==false} canDelete={payload.canDeleteTemplate!==false}/>{selectedForm&&<ChecklistFormDetail form={selectedForm} criteria={criteria} config={configFor(selectedForm)||undefined} onClose={()=>setSelectedFormCode('')} onUse={()=>setTab('run')}/>} {editingForm&&<ChecklistFormEditDetail key={String(editingForm.row_no)+'/'+text(editingForm.code)} form={editingForm} criteria={criteria} config={editingForm.__config||configFor(editingForm)||undefined} departments={[...new Set([...BASE_DEPARTMENTS,...(payload.departments||[])])].filter(Boolean).sort((a:string,b:string)=>a.localeCompare(b,'vi'))} onClose={()=>setEditingForm(null)} onSaved={()=>{setEditingForm(null);onReload();}}/>}</>}
  {tab==='history'&&payload.canViewChecklistHistory!==false&&<><Explorer module="checklists" rows={history} choose={r=>void openHistory(r)}/>
  {pending&&<p role="status">Đang tải chi tiết phiếu…</p>}{failure&&<p role="alert">{failure}</p>}
  <div className="panel-card"><div className="toolbar-line"><div><h3>LỊCH SỬ PHIẾU GIÁM SÁT</h3><p className="muted">Đã lọc theo ngày, bộ phận, nhân viên và mã phiếu ở thanh lọc phía trên. Bấm “XEM CHI TIẾT” để xem một phiếu hoàn chỉnh.</p></div><b>{history.length} phiếu</b></div><details><summary>Cài đặt chỉ số, phân tích và biểu đồ giám sát</summary><Monitor rows={history}/></details>{pageCount>1&&<div className="toolbar-line"><button type="button" disabled={!current} onClick={()=>setPage(current-1)}>Trang trước</button><span>Trang {current+1} / {pageCount}</span><button type="button" disabled={current+1>=pageCount} onClick={()=>setPage(current+1)}>Trang sau</button></div>}<DataTable rows={visibleHistory} columns={['date','formCode','formName','person','department','supervisor','area','shift','applied','pass','fail','na','rate','percentRank','percentKpi','note']} headers={['Ngày','Mã phiếu','Tên phiếu','Nhân viên','Bộ phận','Giám sát','Khu vực','Ca','Áp dụng','Đạt','Không đạt','K.A.D','Tỷ lệ %','Xếp loại','KPI phiếu','Ghi chú']} actionRender={row=><div className="card-actions checklist-history-actions"><button type="button" className="edit-btn" onClick={()=>void openHistory(row)}>XEM CHI TIẾT</button><button disabled={payload.canEditChecklist===false||payload.canScore===false} className="edit-btn" onClick={()=>void openHistory(row,true)}>Sửa lượt chấm</button>{payload.canDeleteChecklist!==false&&<button type="button" className="danger" onClick={()=>onRemove({...row,__module:'checklists'})}>XÓA PHIẾU GIÁM SÁT</button>}</div>}/></div>{selected&&<ChecklistReview row={reviewRow||selected} details={details} onClose={()=>setSelectedId('')}/>}</>}
 </div>;
}
function reportField(row:AnyRecord,column:string){return row[column]??row.data?.[column];}
function reportEvidenceId(row:AnyRecord,module:string){if(module==='tasks')return row.taskId||row.id||row.legacy_id||row.row_no;if(module==='plans')return row.id||row.legacy_id||row.row_no;if(module==='issues')return row.id||row.legacy_id||row.row_no;if(module==='violations')return row.id||row.legacy_id||row.row_no;return row.id||row.legacy_id||row.row_no;}
function ReportImageThumbnail({url,name}:{url:string;name:string}){
 const [failed,setFailed]=useState(false),[reason,setReason]=useState('');
 useEffect(()=>{setFailed(false);setReason('')},[url]);
 async function diagnose(){setFailed(true);setReason('Đang kiểm tra tệp…');try{const r=await fetch(url,{cache:'no-store',credentials:'same-origin'});if(r.ok){setReason('Tệp có thể tải được nhưng trình duyệt không hiển thị ảnh.');return}const j=await r.json().catch(()=>({}));setReason(r.status===403?'Không đủ quyền xem ảnh.':r.status===401?'Phiên đăng nhập đã hết hạn.':j.error||'Không tải được tệp ('+r.status+').')}catch{setReason('Không kết nối được máy chủ minh chứng.')}}
 return <span className="report-evidence-thumbnail"><a className="report-image-preview" href={url} target="_blank" rel="noopener noreferrer" title={'Mở ảnh đầy đủ: '+name}>
  {failed?<span className="report-image-failed">Ảnh chưa hiển thị<small>{reason||'Kiểm tra tệp minh chứng'}</small></span>:<img src={url} alt={name||'Ảnh minh chứng'} loading="lazy" decoding="async" onError={()=>void diagnose()}/>}
  <small>{name||'Xem ảnh đầy đủ'}</small></a>{failed&&<div className="report-image-error-actions"><a className="report-evidence-link" href={url} target="_blank" rel="noopener noreferrer">Mở tệp gốc</a></div>}</span>;
}
function ReportEvidence({value,legacyId,kind,module='checklists',emptyLabel,allowDelete=false}:{value?:any;legacyId?:any;kind:'image'|'document';module?:string;emptyLabel?:string;allowDelete?:boolean}){
 const reference=text(value);
 if(/^https?:\/\//i.test(reference)){
  const url=evidenceUrl(reference);
  if(kind==='image'&&url.startsWith('/api/evidence?open=1'))return <span className="report-evidence-gallery report-evidence-direct"><ReportImageThumbnail url={url} name="Ảnh minh chứng"/></span>;
  return <a className="report-evidence-link" href={url} target="_blank" rel="noopener noreferrer">{kind==='image'?'🖼 XEM ẢNH':'📎 XEM TÀI LIỆU'}</a>;
 }
 if(legacyId||reference)return <EvidenceLinks module={module} legacyId={legacyId} fallback={reference||undefined} kind={kind} allowDelete={allowDelete} previewImages={kind==='image'} hideRetry/>;
 return <span className="report-evidence-empty">{emptyLabel||(kind==='image'?'Chưa có ảnh minh chứng':'Chưa có tài liệu minh chứng')}</span>;
}
function ReportEvidenceDataTable({rows,columns,headers,module}:{rows:AnyRecord[];columns:string[];headers:string[];module:string}){return <div className="table-wrap"><table><thead><tr>{headers.map((header,index)=><th key={index}>{header}</th>)}</tr></thead><tbody>{rows.length?rows.map((row,index)=><tr key={row.row_no||row.id||index}>{columns.map((column,fieldIndex)=>{const value=reportField(row,column);const imageColumn=['imageName','imageRef','errorImage','correctiveImageRef','fixImage','Ảnh minh chứng','Hình ảnh','Hình ảnh lỗi','Hình ảnh khắc phục'].includes(column);const documentColumn=['documentName','documentRef','correctiveDocumentRef','Tài liệu minh chứng','Tài liệu đính kèm','Tài liệu lỗi'].includes(column);const kind=imageColumn?'image':documentColumn?'document':'';return <td data-label={headers[fieldIndex]} key={column} title={kind?'':text(value)}>{kind?<ReportEvidence value={value} legacyId={reportEvidenceId(row,module)} module={module} kind={kind} emptyLabel={kind==='image'?'Chưa có ảnh minh chứng':'Chưa có tài liệu minh chứng'}/>:text(value)||'—'}</td>})}</tr>):<tr><td colSpan={columns.length} className="empty-cell">Chưa có dữ liệu.</td></tr>}</tbody></table></div>}
/**
 * A compact evidence-focused view for sudden violations. Attachments are
 * stacked vertically inside one wide column, while the full source record
 * remains available to the report/export engine.
 */
function ReportViolationEvidenceTable({rows}:{rows:AnyRecord[]}){
 return <div className="table-wrap report-violation-wrap"><table className="record-grid report-violation-table">
  <thead><tr>
   <th>Ngày ghi nhận</th><th>Nhân viên / Bộ phận</th><th>Nội dung vi phạm</th>
   <th>Mức độ / Điểm trừ</th><th>Ghi nhận / Xử lý</th><th>Ghi chú</th>
   <th>Minh chứng thực tế</th>
  </tr></thead>
  <tbody>{rows.length?rows.map((row,index)=>{
   const reference=reportEvidenceId(row,'violations');
   return <tr key={row.id||row.row_no||index}>
    <td data-label="Ngày ghi nhận" className="report-violation-date">{formatDate(row.date)}</td>
    <td data-label="Nhân viên và bộ phận"><b>{row.person||row.name||'—'}</b><small className="report-violation-sub">{row.department||'Chưa có bộ phận'}</small></td>
    <td data-label="Nội dung vi phạm"><strong className="report-row-title">{row.errorName||'Chưa phân loại lỗi'}</strong></td>
    <td data-label="Mức độ và điểm trừ"><b>{row.level||'—'}</b><small className="report-violation-points">−{Math.abs(Number(row.points??row.score??0))} điểm</small></td>
    <td data-label="Ghi nhận và xử lý"><b>{row.recorder||'—'}</b><small className="report-violation-sub">Trạng thái: {row.status||'Chưa xử lý'}</small></td>
    <td data-label="Ghi chú" className="report-violation-note">{row.note||'—'}</td>
    <td data-label="Minh chứng"><div className="report-violation-evidence-stack">
     <section className="report-violation-evidence-photos"><b>Ảnh minh chứng</b>
      <ReportEvidence value={row.imageName} legacyId={reference} module="violations" kind="image" emptyLabel="Chưa có ảnh minh chứng"/>
     </section>
     <section className="report-violation-evidence-documents"><b>Tài liệu minh chứng</b>
      <ReportEvidence value={row.documentName} legacyId={reference} module="violations" kind="document" emptyLabel="Chưa có tài liệu minh chứng"/>
     </section>
    </div></td>
   </tr>
  }):<tr><td colSpan={7} className="empty-cell">Không có vi phạm trong kỳ báo cáo.</td></tr>}</tbody>
 </table></div>
}
function ReportErrorStatsTable({rows}:{rows:AnyRecord[]}){return <div className="table-wrap report-error-stats-wrap"><table className="report-error-stats-table"><thead><tr><th>TÊN LỖI</th><th>SỐ LẦN</th><th>TỔNG ĐIỂM TRỪ</th><th>CẢNH BÁO</th></tr></thead><tbody>{rows.length?rows.map((row,index)=><tr key={row.errorName||index}><td>{row.errorName||'Lỗi chưa phân loại'}</td><td>{row.count||0}</td><td>{row.totalPoints||0}</td><td style={{borderLeft:'8px solid '+(row.color||'#aaa')}}>{row.alertLabel||(row.alert?'Cảnh báo':'—')}</td></tr>):<tr><td colSpan={4} className="empty-cell">Không có lỗi trong kỳ báo cáo.</td></tr>}</tbody></table></div>}

function ReportErrorDetailTable({rows}:{rows:AnyRecord[]}){return <div className="table-wrap report-error-detail-wrap"><table className="record-grid report-error-detail-table"><thead><tr><th>TÊN NHÂN VIÊN</th><th>NỘI DUNG LỖI</th><th>ẢNH MINH CHỨNG / GHI NHẬN</th><th>TÀI LIỆU MINH CHỨNG</th><th>HÌNH ẢNH KHẮC PHỤC</th></tr></thead><tbody>{rows.length?rows.map((row,index)=>{const formId=text(row.formId);const criterionId=text(row.criterionId||row.criterionCode||'criterion');const evidenceIds=[formId+':'+criterionId,formId].filter(Boolean);const fixEvidenceIds=[formId+':'+criterionId+':fix',formId].filter(Boolean);return <tr key={row.row_no||formId+'-'+index}><td data-label="Nhân viên"><b>{row.name||'—'}</b><small className="report-error-sub">Khu vực: {row.area||'Chưa xác định'}</small><small className="report-error-sub">Ngày: {formatDate(row.date)}</small></td><td data-label="Nội dung lỗi"><div className="report-error-content">{row.errorName||row.detail||row.content||'Lỗi chưa có mô tả'}</div>{row.note&&<small className="report-error-sub">Ghi chú: {row.note}</small>}</td><td data-label="Ảnh ghi nhận"><ReportEvidence value={row.imageRef||row.imageName} legacyId={evidenceIds} module="checklists" kind="image" emptyLabel="Chưa có ảnh ghi nhận"/></td><td data-label="Tài liệu"><ReportEvidence value={row.documentRef||row.documentName} legacyId={evidenceIds} module="checklists" kind="document" emptyLabel="Chưa có tài liệu minh chứng"/></td><td data-label="Ảnh khắc phục"><ReportEvidence value={row.correctiveImageRef} legacyId={fixEvidenceIds} module="checklists" kind="image" emptyLabel="Chưa có ảnh khắc phục"/></td></tr>}):<tr><td colSpan={5} className="empty-cell">Không ghi nhận lỗi KHÔNG ĐẠT/KÉM trong kỳ báo cáo.</td></tr>}</tbody></table></div>}

function ReportMatrixMetrics({matrix}:{matrix:AnyRecord}){return <div className="report-matrix-metrics" aria-label="Kết quả toàn phiếu trước khi giới hạn biểu đồ"><div><small>Số phiếu</small><b>{matrix.formCount||0}</b></div><div><small>Lượt tiêu chí hợp lệ</small><b>{matrix.evaluated||0}</b></div><div><small>Đạt</small><b>{matrix.pass||0}</b></div><div><small>Không đạt và kém</small><b>{matrix.fail||0}</b></div><div><small>Tỷ lệ đạt</small><b>{matrix.evaluated?matrix.passRate+'%':'Chưa có dữ liệu'}</b></div></div>}
function ReportMatrixTable({matrix}:{matrix:AnyRecord}){const staff=(matrix.staff||[]) as AnyRecord[];const rows=(matrix.rows||[]) as AnyRecord[];return <div className="report-matrix-block"><div className="table-wrap report-matrix-wrap"><table className="report-matrix-table"><thead><tr><th>Tiêu chí đánh giá</th>{staff.map((person,index)=><th key={person.staffId||person.name||index}><b>{person.name||'Chưa ghi nhận'}</b><small>({person.area||person.areas?.join(' + ')||'Chưa ghi nhận'})</small></th>)}</tr></thead><tbody>{rows.length?rows.map((row,index)=><tr key={row.criterionId||index}><td><b className="matrix-criterion">{row.criterion||'Tiêu chí chưa có tên'}</b><small className="matrix-meta">{[row.formCode,row.group].filter(Boolean).join(' • ')}</small>{row.detail&&row.detail!==row.criterion&&<small className="matrix-detail">{row.detail}</small>}</td>{staff.map((person,personIndex)=>{const value=row.values?.[personIndex]||'';const normalized=normalize(value);return <td key={person.staffId||person.name||personIndex} className={normalized==='kem'?'matrix-poor':normalized==='khong dat'?'matrix-fail':''}>{value}</td>})}</tr>):<tr><td colSpan={Math.max(1,staff.length+1)} className="empty-cell">Chưa có tiêu chí phù hợp để dựng ma trận.</td></tr>}</tbody></table></div></div>}
function ReportMatrixStaffSummary({rows}:{rows:AnyRecord[]}){return <div className="table-wrap report-matrix-summary-wrap"><table className="report-matrix-summary"><thead><tr><th>TÊN NHÂN VIÊN</th><th>KHU VỰC</th><th>TỔNG TIÊU CHÍ ĐƯỢC ĐÁNH</th><th>SỐ TIÊU CHÍ ĐẠT</th><th>SỐ TIÊU CHÍ KHÔNG ĐẠT</th><th>SỐ TIÊU CHÍ KÉM</th><th>TỔNG LỖI</th><th>TỶ LỆ LỖI</th></tr></thead><tbody>{rows.length?rows.map((row,index)=><tr key={row.staffId||row.name||index}><td><b>{row.name||'—'}</b></td><td>{row.area||row.areas?.join(' + ')||'Chưa ghi nhận'}</td><td>{row.total??row.evaluated??0}</td><td className="text-ok">{row.pass||0}</td><td className="text-danger">{row.fail||0}</td><td className="text-danger">{row.poor||0}</td><td className="text-danger">{row.errors??row.fail??0}</td><td>{row.errorRate||0}%</td></tr>):<tr><td colSpan={8} className="empty-cell">Chưa có dữ liệu đánh giá.</td></tr>}</tbody></table></div>}
function reportOpinionFor(opinions:AnyRecord[],filters:AnyRecord,formCode=''){
 return opinions.find(r=>[['department','department'],['person','person'],['fromDate','from'],['toDate','to']].every(([src,key])=>text(r[src])===text(filters[key]))&&text(r.formCode)===text(formCode))||null
}
function ReportOpinionEditor({opinions,filters,formCode='',formName='KẾT LUẬN TỔNG THỂ',onSave}:{opinions:AnyRecord[];filters:AnyRecord;formCode?:string;formName?:string;onSave:(body:AnyRecord)=>void}){const saved=reportOpinionFor(opinions,filters,formCode);const[value,setValue]=useState(text(saved?.opinion));const[state,setState]=useState('');useEffect(()=>{setValue(text(saved?.opinion));},[saved?.row_no,saved?.opinion]);const save=async()=>{if(value===text(saved?.opinion))return;setState('Đang lưu...');const ok:unknown=await onSave({kind:'OPINION',row_no:saved?.row_no,opinionId:saved?.opinionId||`YK-${formCode||'TONG-THE'}-${filters.from||'ALL'}-${filters.to||'ALL'}`,fromDate:filters.from,toDate:filters.to,department:filters.department,person:filters.person,formCode,formName,enteredBy:'Tổ trưởng',status:'Đã lưu',opinion:value});setState(ok===true?'Đã lưu':'Chưa xác nhận lưu');};return <div className="report-opinion-box"><div className="report-opinion-heading"><div><b>✍ Ý KIẾN KHẮC PHỤC CỦA TỔ TRƯỞNG</b><small>{formName}{formCode?` · ${formCode}`:''}</small></div><span className={state.includes('lưu')?'saved':''}>{state|| (saved?.opinion?'Đã có nội dung lưu':'Chưa có nội dung')}</span></div><textarea value={value} onChange={e=>{setValue(e.target.value);setState('Chưa lưu thay đổi')}} onBlur={save} placeholder="Nhập ý kiến, nội dung khắc phục và đề xuất cải tiến..." rows={4}/><small className="report-autosave-hint">Rời khỏi ô nhập để tự động lưu vào Y_KIEN_BAO_CAO.</small></div>}
function reportExcelCell(value:any){return text(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function exportKpiExcel(rows:AnyRecord[],summary:AnyRecord,filePrefix='KPI_100_DIEM'){const columns=[['Mã NV','staffId'],['Họ tên','name'],['Bộ phận','department'],['Chức vụ','position'],['Điểm gốc','base'],['Điểm giao việc','taskScore'],['Điểm bảng kiểm','checklistScore'],['Điểm vi phạm','violationScore'],['Tổng điểm','total'],['Xếp loại','ranking'],['SL giao việc','taskCount'],['SL bảng kiểm','checkCount'],['SL vi phạm','violationCount'],['Chi tiết','details']];const head=columns.map(x=>`<th>${reportExcelCell(x[0])}</th>`).join('');const body=rows.map(row=>`<tr>${columns.map(([,key])=>`<td>${reportExcelCell(Array.isArray(row[key])?row[key].join(' | '):row[key])}</td>`).join('')}</tr>`).join('');const html=`<html><head><meta charset="utf-8"><style>th{background:#1769e0;color:white;padding:8px}td{padding:6px}h2{color:#124bb5}</style></head><body><h2>KPI 100 ĐIỂM</h2><p>Điểm bình quân: ${reportExcelCell(summary?.averageScore||0)}</p><table border="1"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`;const blob=new Blob([`\ufeff${html}`],{type:'application/vnd.ms-excel;charset=utf-8'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`${filePrefix}_${new Date().toISOString().slice(0,10)}.xls`;anchor.click();URL.revokeObjectURL(url);}
function ReportKpiBars({rows}:{rows:AnyRecord[]}){const max=Math.max(100,...rows.map(row=>Number(row.total)||0));return <div className="report-kpi-bars"><div className="report-subsection-title">Điểm KPI theo nhân viên · Thang hiển thị đến {max} điểm</div>{rows.length?rows.map((row,index)=><div className="report-kpi-bar-row" key={row.staffId||row.name||index}><span>{row.name||'—'}</span><div><i style={{width:`${Math.max(0,Math.min(100,(Number(row.total)||0)/max*100))}%`,background:row.rankingColor||'#16a34a'}}/></div><b>{row.total||0}</b></div>):<div className="empty compact">Chưa có dữ liệu KPI để dựng biểu đồ.</div>}</div>}
function ReportIssueInlineTable({rows,onSave}:{rows:AnyRecord[];onSave:(body:AnyRecord)=>void}){return <div><p className="report-autosave-hint">Các ô đã chỉnh sửa sẽ tự động lưu khi rời khỏi ô nhập.</p><div className="table-wrap"><table className="record-grid report-inline-table report-issue-inline-table"><thead><tr><th>Mã</th><th>Ngày</th><th>Bộ phận</th><th>Nội dung</th><th>Nguyên nhân</th><th>Phương án</th><th>Phụ trách</th><th>Hạn</th><th>Trạng thái</th><th>Kiến nghị</th><th>Ghi chú</th></tr></thead><tbody>{rows.length?rows.map(row=><ReportIssueInlineRow key={row.row_no||row.id} row={row} onSave={onSave}/>):<tr><td colSpan={11} className="empty-cell">Chưa có dữ liệu.</td></tr>}</tbody></table></div></div>}
function ReportIssueInlineRow({row,onSave}:{row:AnyRecord;onSave:(body:AnyRecord)=>void}){const[state,setState]=useState({...row});const save=(field:string)=>onSave({kind:'ISSUE',row_no:row.row_no,[field]:state[field]});const evidenceId=reportEvidenceId(row,'issues');const input=(field:string,label:string,area=false)=><>{area?<textarea aria-label={label} rows={2} value={text(state[field])} onChange={e=>setState(x=>({...x,[field]:e.target.value}))} onBlur={()=>save(field)}/>:<input aria-label={label} value={text(state[field])} onChange={e=>setState(x=>({...x,[field]:e.target.value}))} onBlur={()=>save(field)}/>}</>;return <tr><td data-label="Mã">{row.id||'—'}</td><td data-label="Ngày ghi nhận">{input('date','Ngày ghi nhận')}</td><td data-label="Bộ phận">{input('department','Bộ phận')}</td><td data-label="Nội dung">{input('issue','Nội dung',true)}<div className="report-row-evidence"><div><b>Ảnh minh chứng:</b> <ReportEvidence value={row.imageName} legacyId={evidenceId} module="issues" kind="image" emptyLabel="Chưa có ảnh minh chứng"/></div><div><b>Tài liệu minh chứng:</b> <ReportEvidence value={row.documentName} legacyId={evidenceId} module="issues" kind="document" emptyLabel="Chưa có tài liệu minh chứng"/></div></div></td><td data-label="Nguyên nhân">{input('cause','Nguyên nhân',true)}</td><td data-label="Phương án xử lý">{input('action','Phương án xử lý',true)}</td><td data-label="Người phụ trách">{input('owner','Người phụ trách')}</td><td data-label="Thời hạn">{input('deadline','Thời hạn')}</td><td data-label="Trạng thái">{input('status','Trạng thái')}</td><td data-label="Kiến nghị">{input('recommendation','Kiến nghị',true)}</td><td data-label="Ghi chú">{input('note','Ghi chú',true)}</td></tr>}

function AdvancedForm({children}:{children:React.ReactNode}){
 const [seen,load]=useState(false)
 return <details onToggle={e=>{if(e.currentTarget.open)load(true)}}><summary>Phân tích nâng cao và xuất riêng từng phiếu</summary>{seen&&children}</details>
}
function ScriptReportsView({mode,payload,requestedScope,onCreate,onEdit,onRemove,onInline,filterBar,loading,error}:{mode:string;requestedScope:string;filterBar:React.ReactNode;loading:boolean;error:string;payload:AnyRecord;onCreate:()=>void;onEdit:(row:AnyRecord)=>void;onRemove:(row:AnyRecord)=>void;onInline:(body:AnyRecord)=>void}){
 const selected=Array.isArray(payload.filters?.reportSection)?payload.filters.reportSection as string[]:text(payload.filters?.reportSection||'').split(',').filter(Boolean);
 const show=(name:string)=>!Array.isArray(payload.filters?.reportSection)&&!selected.length||selected.includes(name)||reportGroupOptions(name).some(option=>selected.includes(`${name}:${option.key}`));const showWorkType=(section:string,key:string)=>!Array.isArray(payload.filters?.reportSection)&&!selected.length||selected.includes(section)||selected.includes(`${section}:${key}`);
 const summary=payload.summary||{},hero=payload.reportHero,matrices=(payload.formMatrices||[]) as AnyRecord[];
 const briefs=useMemo(()=>checklistBriefs(payload),[payload])
 const [selectedMatrixCodes,setSelectedMatrixCodes]=useState<string[]|null>(null);
 const matrixCodes=matrices.map((matrix,index)=>text(matrix.formCode)||'__form_'+index);
 const effectiveMatrixCodes=selectedMatrixCodes===null
  ?matrixCodes
  :selectedMatrixCodes.length&&!selectedMatrixCodes.some(code=>matrixCodes.includes(code))
   ?matrixCodes.slice(0,1)
   :selectedMatrixCodes.filter(code=>matrixCodes.includes(code));
 const visibleMatrices=matrices.filter((_,index)=>effectiveMatrixCodes.includes(matrixCodes[index]));
 const toggleMatrixCode=(code:string,checked:boolean)=>setSelectedMatrixCodes(checked
  ?Array.from(new Set([...effectiveMatrixCodes,code]))
  :effectiveMatrixCodes.filter(value=>value!==code));

 const reportRows=(payload.rows||[]) as AnyRecord[];
 const issueRows=(payload.issues||[]) as AnyRecord[];
 const reportRoot=useRef<HTMLDivElement>(null);
 const planRef=useRef<import("../lib/studio-slides").SlidePlan|null>(null)
 const [metric,setMetric]=useState('');
 const taskList=recordArray(payload.tasks);
 const drill:Record<string,{rows:AnyRecord[];fields:string[];labels:string[]}>={
  tasks:{rows:taskList,fields:['title','assignee','endDate','status'],labels:['Công việc','Người thực hiện','Hạn','Trạng thái']},
  plans:{rows:recordArray(payload.plans),fields:['type','content','owner','toDate'],labels:['Loại','Kế hoạch','Phụ trách','Hạn']},
  checks:{rows:recordArray(payload.checks),fields:['date','formName','person','department','pass','fail','applied'],labels:['Ngày','Phiếu','Nhân viên','Bộ phận','Đạt','Không đạt','Áp dụng']},
  violations:{rows:recordArray(payload.violations),fields:['date','errorName','person','department'],labels:['Ngày','Lỗi','Nhân viên','Bộ phận']},
  issues:{rows:issueRows,fields:['issue','action','owner','deadline'],labels:['Tồn tại','Phương án','Phụ trách','Hạn']},
 };
 drill.done={...drill.tasks,rows:taskList.filter(row=>row.reportDone)};
 drill.late={...drill.tasks,rows:taskList.filter(row=>row.reportOverdue)};
 const progress=show('overview')?departmentProgress(reportRows):[];
 const [theme,setTheme]=useState<ThemeKey>('ocean')
 const [view,setView]=useState<View>('combined')
 const [tab,setTab]=useState('Tất cả'),[search,searchFor]=useState('')
 const windowTitle=payload.upcoming?payload.upcoming.label+' · '+displayPeriod(payload.upcoming.from+' – '+payload.upcoming.to):'Kế hoạch kỳ tiếp theo'
 const order=['overview','tasks','checklists','routine','sudden','matrix','kpi','incidents','issues','weekly','monthly','next-week']
 const regions=REPORT_SECTIONS.filter(s=>show(s.id)).sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)).map(r=>({...r,label:r.id==='next-week'?windowTitle:r.label.replace(/^\d+\. /,'')}))
 const subset=(name:string,items:AnyRecord[])=>recordArray(items).filter(r=>showWorkType(name,taskWorkTypeKey(r.workType||r['Loại công việc'])))
 const analysisData={...payload,tasks:subset('tasks',payload.tasks),nextWeekPlan:subset('next-week',payload.nextWeekPlan),formMatrices:visibleMatrices}
 const insights=regions.map(r=>finding(r.id as Topic,analysisData))
 const tabs=['Tất cả','Trọng điểm và đột xuất','Dài hạn và khác','Hoàn thành','Chưa hoàn thành','Quá hạn','Chờ phê duyệt']
 const [allTasks,setAllTasks]=useState(false)
 const [page,pageTo]=useState(0),[sort,sortBy]=useState(''),[exporting,exportMode]=useState(false)
 const taskRows=analysisData.tasks.filter(r=>{
  const i=tabs.indexOf(tab)
  return (!search||normalize([r.title,r.assignee,r.status,r.department].join(' ')).includes(normalize(search)))&&
  (i===0||(i===1||i===2?taskWorkTypeKey(r.workType||r['Loại công việc'])===TASK_WORK_TYPE_OPTIONS[i-1].key:i===3?r.reportDone:i===4?!r.reportDone:i===5?r.reportOverdue:isWaitingManager(r.approvalStatus)))
 })
 if(sort)taskRows.sort((a,b)=>text(a[sort]).localeCompare(text(b[sort]),'vi',{numeric:true}))
 const pages=Math.max(1,Math.ceil(taskRows.length/25)),currentPage=Math.min(page,pages-1)
 const series:Series[]=[]
 const add=(id:string,title:string,rows:AnyRecord[],name:string,value?:string)=>{
  if(!show(id)||!rows.length)return
  const totals=new Map<string,number>()
  for(const r of rows){
   const label=text(r[name])||'Chưa phân loại'
   const n=value?Number(r[value]):1
   if(Number.isFinite(n))totals.set(label,(totals.get(label)||0)+n)
  }
  if(totals.size)series.push({id,title,labels:[...totals.keys()],values:[...totals.values()]})
 }
 add('tasks','Công việc theo trạng thái',analysisData.tasks,'status')
 const [monitorConfig,updateMonitor]=useState<Choice>()
 const mc=monitorConfig||defaultMonitor
 const monitorPoints=summarize(recordArray(payload.checks),mc)
 const mTitle=metrics[mc.metric]+' · '+monitorGroups[mc.axis as keyof typeof monitorGroups]
 const mGraph=<><Controls c={mc} set={updateMonitor} chartOnly/><Graph rows={monitorPoints} c={mc}/></>
 const validPoints=monitorPoints.filter(r=>pointValue(r,mc)!==null)
 if(show('checklists')&&monitorPoints.length)series.push({id:'checklists',title:mTitle,labels:validPoints.map(r=>r.label),values:validPoints.map(r=>pointValue(r,mc)!)})
 add('routine','Lỗi thường quy · số lượt',recordArray(payload.errorStats),'errorName','count')
 add('sudden','Vi phạm theo loại',recordArray(payload.violations),'errorName')
 add('incidents','Sự cố theo trạng thái',recordArray(payload.incidentIssues),'status')
 add('issues','Tồn tại theo trạng thái',recordArray(payload.otherIssues),'status')
 add('weekly','Kế hoạch tuần trong kỳ',recordArray(payload.weekly),'status')
 add('monthly','Kế hoạch tháng trong kỳ',recordArray(payload.monthly),'status')
 add('next-week',windowTitle,analysisData.nextWeekPlan,'source')
 const kpis=recordArray(payload.kpiReport?.rows).filter(r=>r.total!=null&&r.total!==''&&Number.isFinite(Number(r.total)))
 if(show('kpi')&&kpis.length)series.push({id:'kpi',title:'Điểm KPI từng nhân viên',labels:kpis.map(r=>[r.name,r.staffId].filter(Boolean).join(' · ')),values:kpis.map(r=>Number(r.total)||0)})
 const period=[payload.filters?.from,payload.filters?.to].filter(Boolean).join(' – ')
 const scope=[payload.filters?.department||hero?.department||'Toàn khoa KSNK',payload.filters?.person].filter(Boolean).join(' · ')
 const ready=!!payload.filters&&!loading&&!error
 const stamp=JSON.stringify(payload.filters)
 const scopeStamp=reportScopeKey(payload.filters?.department,payload.filters?.person)
 const showPrivate=!!payload.filters&&!payload.filters.person&&scopeStamp===requestedScope
 const [custom,setCustom]=useState<{scopeStamp:string;packet?:import('../lib/team-script').Packet}>()
 const packet=showPrivate&&custom?.scopeStamp===scopeStamp?packetForPeriod(custom.packet,payload.filters.from,payload.filters.to):undefined
 const [layouts,setLayouts]=useState<Record<string,Layout>>({})
 const chooseStyle=(id:string,v:Layout)=>{
  setLayouts(old=>({...old,[id]:v}))
  if(v!=='table')configure(old=>old[id]?.type==='table'?{...old,[id]:{...old[id],type:'horizontal'}}:old)
 }
 const [picks,configure]=useState<Record<string,Choice>>({})
 const matrixList=selectedMatrixCodes===null?matrices:visibleMatrices
 const byForm=new Map(matrixList.map((m:AnyRecord)=>['form-'+(m.formCode||'__FORM__'+m.formName),m] as const))
 function analysis(id:string){
  const matrix=byForm.get(id) as AnyRecord|undefined
  if(!matrix)return null
  const c=picks[id]||areaChoice
  return <>{!picks[id]&&<b>Tỷ lệ đạt theo khu vực</b>}<Controls matrix c={c} set={next=>{configure(old=>({...old,[id]:next}));chooseStyle(id,next.type==='table'?'table':layouts[id]==='both'?'both':'bars')}}/>
  {c.type!=='horizontal'&&c.type!=='table'&&layouts[id]!=='table'&&<Graph c={c} rows={perForm(matrix.marks||[],c)}/>}</>
 }
 const cards=makeCards(analysisData,insights,matrixList,windowTitle).map(c=>{
  const layout=layouts[c.id]??(view==='charts'?'bars':c.id==='kpi'||view==='details'?'both':'bars')
  const matrix=byForm.get(c.id) as AnyRecord|undefined
  if(!matrix||!picks[c.id])return displayCard(c,layout)
  const pick=picks[c.id],points=perForm(matrix.marks||[],pick)
  const max=metrics[pick.metric].includes('%')?100:Math.max(1,...points.map(r=>pointValue(r,pick)??0))
  const lines=points.map(r=>{const n=pointValue(r,pick);return {label:r.label,detail:n===null?'—':n.toLocaleString('vi-VN')+(metrics[pick.metric].includes('%')?'%':''),ratio:n==null?undefined:n/max,color:'1469CA'}})
  return displayCard({...c,summary:metrics[pick.metric]+' · '+c.summary,plot:layout==='table'?undefined:chartData(points,pick),items:pick.type==='horizontal'?lines:[],rows:lines.map((a,i)=>({...a,detail:a.detail+' · '+points[i].pass+'/'+points[i].total+' đạt'}))},pick.type==='table'?'table':layout)
 })
 const kpiCard=cards.find(c=>c.id==='kpi')
 const headline=snapshot(recordArray(payload.tasks),summary)
 const exportCards:Card[]=cards.map(c=>{
  if(c.id==='overview')return {...c,headline}
  if(view==='charts'&&c.mix?.length)return {...c,items:[]}
  if(c.id!=='tasks')return c
  const list=view==='details'?taskRows:analysisData.tasks
  return {...c,badge:String(list.length),...(view==='details'?{mix:[],summary:list.length+' công việc sau lọc'}:{}),items:list.map((r:AnyRecord)=>({
   label:[r.title||r.content||'Chưa có tên',r.description].filter(Boolean).join(' · '),
   detail:[r.assignee||r.owner,formatDate(r.endDate||r.toDate),r.status,r.evalStatus,r.approvalStatus&&approvalLabel(r.approvalStatus),r.qlNote||r.managerOpinion||r.note,r.approvalResponse].filter(Boolean).join(' · '),alert:!!r.reportOverdue
  }))}
 })
 if(monitorConfig&&show('checklists')&&monitorPoints.length){
  const max=metrics[mc.metric].includes('%')?100:Math.max(1,...validPoints.map(r=>pointValue(r,mc)!))
  exportCards.push({id:'checkSummary',code:'checkSummary',region:'checklists',title:'Giám sát · '+mTitle,badge:monitorPoints.length+' nhóm',summary:mTitle,original:'',note:'',plot:chartData(monitorPoints,mc),items:monitorPoints.map(r=>{
   const v=pointValue(r,mc)
   return {label:r.label,detail:v===null?'—':v.toLocaleString('vi-VN')+(metrics[mc.metric].includes('%')?'%':''),ratio:mc.type==='horizontal'&&v!==null?v/max:undefined,color:'116ACB'}
  })})
 }
 if(packet&&payload.canExport)exportCards.push(...performanceCards(packet.blocks))
 
 async function saveNote(card:Card,value:string){
  const f=payload.filters
  if(!ready||!f)return false
  const ok:unknown=await onInline({kind:'OPINION',row_no:card.saved?.row_no,opinionId:card.saved?.opinionId||('YK-'+crypto.randomUUID()),fromDate:f.from,toDate:f.to,department:f.department,person:f.person,formCode:card.code,formName:card.title,status:'Đã lưu',opinion:value})
  return ok===true
 }
 function noteFor(id:string){
  const card=cards.find(c=>c.id===id)
  return card?<Note key={stamp+card.code} card={card} save={saveNote}/>:null
 }
 function detail(c:Card){
  if(c.region==='matrix')setSelectedMatrixCodes([c.code])
  if(c.rows&&c.layout==='bars')chooseStyle(c.id,'both')
  setView('details')
  requestAnimationFrame(()=>reportRoot.current?.querySelector('[data-report-region="'+c.region+'"]')?.scrollIntoView({block:'start'}))
 }
 return <div className="module-stack report-screen" data-view={view} ref={reportRoot}>
  <header className="page-heading">
   <div><h2>Báo cáo giao ban</h2><p>{payload.filters?scope+'  ·  '+displayPeriod(period):'Báo cáo giao ban KSNK'}</p></div>
   <Dialog key={stamp+view} onOpenChange={exportMode}><DialogTrigger asChild><Button disabled={!ready||!payload.canExport||mode==="design"}><Presentation size={18}/>Xem trước và xuất PowerPoint</Button></DialogTrigger>
    <DialogContent className="export-dialog"><DialogTitle>Xuất báo cáo</DialogTitle>
     <DialogDescription>{scope} · {displayPeriod(period)}</DialogDescription>
     {ready&&payload.canExport&&<CompactExport key={stamp+JSON.stringify(packet?.blocks.map(b=>[b.title,b.reportPeriod]))} cards={exportCards} period={displayPeriod(period)} scope={scope}/>}
     <details className="mc-more"><summary>Xuất nâng cao · bảng đầy đủ, minh chứng, báo cáo tổ và Excel</summary>
     <ScreenReportExport view={view} series={series.filter(s=>s.id!=='kpi'||kpiCard?.layout!=='table')} remark={text(reportOpinionFor(payload.opinions||[],payload.filters||{},'__BRIEFING__')?.opinion)} briefs={briefs} matrixIds={matrices.map((_,i)=>i).filter(i=>effectiveMatrixCodes.includes(matrixCodes[i]))} packet={packet} planRef={planRef} findings={insights} theme={theme} setTheme={setTheme} progress={progress} canExport={ready&&payload.canExport===true} root={reportRoot} regions={regions} summary={summary} scope={scope} period={period}/>
     {ready&&payload.canExport&&<BriefingExport theme={theme} filters={payload.filters||{}} options={payload.departments||[]}/>}
     </details>
    </DialogContent>
   </Dialog>
  </header>
  {filterBar}
  {mode!=='design'&&<ViewBar value={view} change={setView}/>}
  {showPrivate&&<div hidden={view!=='combined'&&!['team','all','overview','design'].includes(mode)}><DynamicPanel extra={ready&&payload.canExport&&packet?.blocks.length?<details className="gb-export"><summary>Xem trước và xuất PowerPoint · Hiệu suất</summary><CompactExport key={stamp+JSON.stringify(packet.blocks.map(b=>[b.title,b.reportPeriod]))} cards={performanceCards(packet.blocks)} period={displayPeriod(period)} scope={scope}/></details>:null} key={'dyn'+scopeStamp} data={{...payload,summaryCharts:view==='combined'&&mode!=='design'}} query={paramsFor('reports',payload.filters)} generalReady={ready} change={packet=>setCustom({scopeStamp,packet})}/></div>}
  {ready&&mode!=='design'&&<Metrics key={stamp} data={headline}/>}
  {ready&&mode!=='design'&&view==='combined'&&<section className="summary-charts115" aria-label="Biểu đồ tổng hợp">
    {series.length?<Plots series={series} monitor={mGraph} detail={id=>{const c=cards.find(item=>item.region===id||item.id===id);if(c)detail(c);else{setView('details');requestAnimationFrame(()=>reportRoot.current?.querySelector('[data-report-region="'+id+'"]')?.scrollIntoView({block:'start'}))}}}/>:<p className="muted">Chưa có dữ liệu để vẽ biểu đồ cho các mục đã chọn trong kỳ.</p>}
  </section>}
  {error&&<div className="error-box" role="alert">{error}</div>}
  {loading&&<div className="report-loading" role="status">Đang tải báo cáo…</div>}
  {ready&&!payload.canExport&&<p className="muted">Tài khoản chưa được cấp quyền xuất báo cáo.</p>}
  {payload.filters&&mode!=='design'&&view!=='details'&&<div inert={!ready}><FormSettings.Provider value={analysis}><Board register={<WorkRegister rows={analysisData.tasks} readonly/>} change={chooseStyle} key={stamp} cards={cards} charts={view==='charts'} period={displayPeriod(period)} scope={scope} save={saveNote} open={detail}/></FormSettings.Provider></div>}
  {payload.filters&&<div className="report-content" inert={!ready}>
  {ready&&['overview','improve'].includes(mode)&&<details className="mc-more"><summary>So sánh kỳ, dữ liệu chuyển tiếp và lịch sử giao ban</summary><Operations key={'op'+stamp} data={payload} theme={theme} scope={scope} admin={payload.manageEditions===true} mode={mode} period={displayPeriod(period)} query={paramsFor('reports',payload.filters)} packet={packet}/></details>}
  {ready&&mode==='design'&&<Studio admin={payload.manageEditions===true} packet={packet} planRef={planRef} theme={theme} key={stamp} query={paramsFor('reports',payload.filters)} sources={{...drill,overview:{rows:reportRows,fields:['department','taskCount','completedTasks','overdueTasks','checklistCount','violationCount'],labels:['Bộ phận','Tổng giao','Hoàn thành','Quá hạn','Phiếu','Vi phạm']},staff:{rows:recordArray(payload.kpiReport?.rows),fields:['department','position','name'],labels:['Bộ phận','Chức vụ','Nhân viên']},kpi:{rows:recordArray(payload.kpiReport?.rows),fields:['name','department','total'],labels:['Nhân viên','Bộ phận','Điểm KPI']}}} period={displayPeriod(period)} canExport={payload.canExport===true} scope={scope}/>}
  {view==='details'&&show('overview')&&mode!=='design'&&<details className="mc-more"><summary>Tra cứu chỉ số theo bộ phận</summary><ReportOverview summary={summary} progress={progress} showProgress={false} metric={metric} choose={setMetric}>{drill[metric]&&<DataTable rows={drill[metric].rows} columns={drill[metric].fields} headers={drill[metric].labels}/>}</ReportOverview></details>}
  {mode!=='design'&&(view==='details'||exporting)&&<div className="mc-detail"><ReportIndex sections={regions}/><div className="bg-tables">

{show('overview')&&<div data-report-region="overview" style={{display:show('overview')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Chỉ số tổng quan</h3><span className="section-volume">{reportRows.length} bộ phận</span><DataTable rows={reportRows} columns={['department','taskCount','completedTasks','overdueTasks','violationCount','violationPoints','checklistCount','checklistApplied','checklistPass','checklistFails','checklistNa','checklistRate','planCount','openPlans','issueCount']} headers={['Bộ phận','Tổng CV','Hoàn thành','Quá hạn','Vi phạm','Điểm trừ','Phiếu kiểm','Áp dụng','Đạt','Không đạt','K.A.D','Tỷ lệ %','Kế hoạch','Chưa xong','Tồn tại']}/>{noteFor('overview')}</div>}
{show('tasks')&&<div data-report-region="tasks" style={{display:show('tasks')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Kết quả thực hiện công việc</h3><span className="section-volume">{analysisData.tasks.length} công việc</span>
   <div className="brief-counts">{[
    ['Tổng trong kỳ',analysisData.tasks.length],
    ['Hoàn thành',analysisData.tasks.filter(r=>r.reportDone).length],
    ['Quá hạn',analysisData.tasks.filter(r=>r.reportOverdue).length],
    ['Chờ phê duyệt',analysisData.tasks.filter(r=>isWaitingManager(r.approvalStatus)).length]
   ].map(([name,n])=><div key={name}><span>{name}</span><b>{n}</b></div>)}</div>
   <div className="bg-tabs">{tabs.map(t=><button type="button" aria-pressed={tab===t} key={t} onClick={()=>{setTab(t);pageTo(0)}}>{t}</button>)}<input aria-label="Tìm công việc" placeholder="Tìm công việc, nhân viên…" value={search} onChange={e=>{searchFor(e.target.value);pageTo(0)}}/>
    <select aria-label="Sắp xếp công việc" value={sort} onChange={e=>{sortBy(e.target.value);pageTo(0)}}><option value="">Thứ tự gốc</option><option value="assignee">Người thực hiện</option><option value="endDate">Hạn gần nhất</option><option value="title">Tên công việc</option><option value="status">Trạng thái</option></select></div>
   <p className="report-autosave-hint">{taskRows.length} dòng · Bộ lọc áp dụng cho bảng và bản xuất theo lựa chọn ở chế độ chi tiết. Rời ô để lưu chỉnh sửa.</p>
   {pages>1&&<button type="button" className="bg-fold" onClick={()=>setAllTasks(!allTasks)}>{allTasks?'Chia trang':'Hiện tất cả '+taskRows.length+' việc'}</button>}
   <ReportInlineTable full={exporting} rows={exporting||allTasks?taskRows:taskRows.slice(currentPage*25,currentPage*25+25)} kind="TASK" onSave={onInline}/>
   {pages>1&&<div className="bg-tabs"><button type="button" onClick={()=>setAllTasks(!allTasks)}>{allTasks?'Chia trang':'Hiện tất cả '+taskRows.length+' việc'}</button></div>}
   {pages>1&&!allTasks&&<div className="bg-tabs"><button type="button" disabled={!currentPage} onClick={()=>pageTo(currentPage-1)}>← Trước</button><span>Trang {currentPage+1} / {pages}</span><button type="button" disabled={currentPage+1>=pages} onClick={()=>pageTo(currentPage+1)}>Sau →</button></div>}{noteFor('tasks')}</div>}
{['checklists', 'routine', 'sudden', 'matrix'].some(show)&&<h3 className="bg-group">Giám sát chuyên môn</h3>}
{show('checklists')&&<div data-report-region="checklists" style={{display:show('checklists')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Kết quả bảng kiểm giám sát</h3><span className="section-volume">{payload.checks?.length||0} phiếu</span>{mGraph}<ReportEvidenceDataTable rows={payload.checks||[]} columns={['date','formCode','formName','person','department','applied','pass','fail','na','rate','percentRank','percentKpi','note','imageName','documentName']} headers={['Ngày','Mã phiếu','Tên phiếu','Nhân viên','Bộ phận','Áp dụng','Đạt','Không đạt','K.A.D','Tỷ lệ %','Xếp loại','KPI phiếu','Ghi chú','Ảnh minh chứng','Tài liệu minh chứng']} module="checklists"/><p className="report-conclusion">Tỷ lệ đạt bình quân: {summary.checklistAvgRate||0}% · Không đạt: {summary.checklistFails||0} · Không áp dụng: {summary.checklistNa||0}</p>{noteFor('checklists')}</div>}
{show('routine')&&<div data-report-region="routine" style={{display:show('routine')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Phân tích lỗi thường quy</h3><span className="section-volume">{payload.errorStats?.length||0} loại lỗi</span><ReportErrorStatsTable rows={payload.errorStats||[]}/><div className="report-analysis-box"><b>Phân bố lỗi trong kỳ</b>{(payload.routineAnalysis||[]).map((item:string,index:number)=><p key={index}>{item}</p>)}</div>{noteFor('routine')}</div>}
{show('sudden')&&<div data-report-region="sudden" style={{display:show('sudden')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Lỗi đột xuất và vi phạm</h3><span className="section-volume">{payload.violations?.length||0} vi phạm</span><div className="report-analysis-box"><b>Phân bố lỗi trong kỳ</b>{(payload.suddenAnalysis||[]).map((item:string,index:number)=><p key={index}>{item}</p>)}</div><ReportErrorStatsTable rows={payload.suddenErrorStats||[]}/><ReportViolationEvidenceTable rows={payload.violations||[]}/>{noteFor('sudden')}</div>}
  <div data-report-region="matrix" style={{display:show('matrix')||show('checklists')&&matrices.length?undefined:'none'}} className="panel-card"><div className="toolbar-line"><div><h3 className="region-heading">Ma trận theo từng phiếu giám sát</h3><span className="section-volume">{visibleMatrices.length} mẫu đang xem</span><p className="muted">Tích chọn một hoặc nhiều phiếu để xem đồng thời. Chỉ lấy dữ liệu trong kỳ báo cáo và phạm vi đã lọc.</p></div><strong className="report-matrix-selected-count">{effectiveMatrixCodes.length}/{matrices.length} phiếu đang xem</strong></div>
   <fieldset className="report-matrix-multiselect" aria-label="Chọn nhiều phiếu giám sát">
    <legend>CHỌN PHIẾU GIÁM SÁT CẦN HIỂN THỊ</legend>
    <div className="report-matrix-select-actions">
     <button type="button" onClick={()=>setSelectedMatrixCodes(matrixCodes)} disabled={!matrices.length||effectiveMatrixCodes.length===matrices.length}>✓ CHỌN TẤT CẢ</button>
     <button type="button" onClick={()=>setSelectedMatrixCodes([])} disabled={!effectiveMatrixCodes.length}>BỎ CHỌN TẤT CẢ</button>
     <span>{effectiveMatrixCodes.length} phiếu được chọn trong {matrices.length} phiếu có dữ liệu</span>
    </div>
    <div className="report-matrix-select-list">
     {matrices.map((matrix,index)=>{const code=matrixCodes[index];return <label key={code} className={'report-matrix-select-item'+(effectiveMatrixCodes.includes(code)?' selected':'')}>
      <input type="checkbox" checked={effectiveMatrixCodes.includes(code)} onChange={event=>toggleMatrixCode(code,event.target.checked)}/>
      <span><b>{matrix.formCode||'Phiếu '+(index+1)}</b><small>{matrix.formName||'Chưa đặt tên phiếu'}</small></span>
     </label>})}
    </div>
    {!matrices.length&&<p className="muted">Không có mẫu phiếu giám sát trong kỳ và phạm vi này.</p>}
   </fieldset>{visibleMatrices.length?visibleMatrices.map((matrix:AnyRecord,index:number)=><div className="report-matrix-card" key={matrix.formCode||index}><div className="report-matrix-head">Phiếu {index+1} — {matrix.formCode||''} — {matrix.formName||''}</div><div className="report-matrix-body">{cards.filter(c=>c.id==='form-'+(matrix.formCode||'__FORM__'+matrix.formName)).map(c=><div key={c.code}><small>Giao ban và PowerPoint</small><StylePicker card={c} change={chooseStyle}/>{analysis(c.id)}{c.layout!=='table'&&<div className="mc-wrap">{c.items.filter(i=>i.ratio!=null).map((i,n)=><div className="mc-bar" key={n}><span>{i.label}</span><b>{i.detail}</b><i><em style={{width:(i.ratio||0)*100+'%',background:'#'+i.color}}/></i></div>)}</div>}</div>)}<ReportMatrixMetrics matrix={matrix}/><AdvancedForm><MatrixExplorer marks={matrix.marks||[]} form={matrix.formName} code={matrix.formCode} filters={payload.filters} canExport={payload.canExport===true}/></AdvancedForm><details open={cards.some(c=>c.code===matrix.formCode&&c.layout!=='bars')}><summary>Chi tiết tiêu chí × nhân viên</summary><ReportMatrixTable matrix={matrix}/></details><div className="report-form-error-block"><h5>CHI TIẾT LỖI &amp; HÌNH ẢNH GHI NHẬN{matrix.formCode&&<> — {matrix.formCode}</>}</h5><ReportErrorDetailTable rows={matrix.errorDetails||[]}/></div><details><summary>Phân tích tự động</summary><div className="report-analysis-box"><b>Nhận xét phiếu</b><p>{briefs[matrices.indexOf(matrix)]?.conclusion||matrix.conclusion}</p><b>Kiến nghị và hướng khắc phục</b><p>{briefs[matrices.indexOf(matrix)]?.recommendation}</p></div></details>{noteFor('form-'+(matrix.formCode||'__FORM__'+matrix.formName))}</div></div>):<div className="empty compact">{!matrices.length?'Chưa có dữ liệu ma trận bảng kiểm.':'Chưa chọn phiếu giám sát. Hãy tích ô tại danh sách phía trên.'}</div>}</div>
{show('kpi')&&<div data-report-region="kpi" style={{display:show('kpi')?undefined:'none'}} className="panel-card"><div className="toolbar-line"><div><h3 className="region-heading">KPI nhân viên</h3><span className="section-volume">{payload.kpiReport?.rows?.length||0} nhân viên</span><p className="muted">Công thức: 100 + điểm giao việc + điểm bảng kiểm − điểm vi phạm.</p></div><button type="button" className="add-btn" disabled={!payload.canExport} onClick={()=>exportKpiExcel((payload.kpiReport?.rows||[]) as AnyRecord[],payload.kpiReport?.summary||{})}>⇩ XUẤT EXCEL</button></div><div className="report-kpi-summary"><div><small>Tổng điểm gốc</small><b>{(payload.kpiReport?.rows||[]).reduce((sum:number,row:AnyRecord)=>sum+Number(row.base||0),0)}</b></div><div><small>Điểm giao việc</small><b>{(payload.kpiReport?.rows||[]).reduce((sum:number,row:AnyRecord)=>sum+Number(row.taskScore||0),0)}</b></div><div><small>Điểm bảng kiểm</small><b>{(payload.kpiReport?.rows||[]).reduce((sum:number,row:AnyRecord)=>sum+Number(row.checklistScore||0),0)}</b></div><div><small>Điểm vi phạm</small><b>{(payload.kpiReport?.rows||[]).reduce((sum:number,row:AnyRecord)=>sum+Number(row.violationScore||0),0)}</b></div><div><small>KPI bình quân</small><b>{payload.kpiReport?.summary?.averageScore||0}</b></div></div> {kpiCard&&<StylePicker card={kpiCard} change={chooseStyle}/>}{kpiCard?.layout!=='table'&&<ReportKpiBars rows={kpis}/>}{kpiCard?.layout!=='bars'&&<><DataTable rows={payload.matrixRows||[]} columns={['staffId','name','department','formCodes','forms','evaluated','pass','fail','errorRate']} headers={['Mã NV','Họ tên','Bộ phận','Phiếu','Số phiếu','Đánh giá','Đạt','Không đạt','Tỷ lệ lỗi %']}/><DataTable rows={payload.kpiReport?.rows||[]} columns={['staffId','name','department','position','base','taskScore','checklistScore','violationScore','total','ranking','taskCount','checkCount','violationCount','details']} headers={['Mã NV','Họ tên','Bộ phận','Chức vụ','Gốc','Giao việc','Bảng kiểm','Vi phạm','Tổng KPI','Xếp loại','CV','BK','VP','Chi tiết']}/></>}{noteFor('kpi')}</div>}
{['incidents', 'issues'].some(show)&&<h3 className="bg-group">Sự cố và cải tiến</h3>}
{show('incidents')&&<div data-report-region="incidents" style={{display:show('incidents')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Nhật ký sự cố</h3><span className="section-volume">{payload.incidentIssues?.length||0} sự cố</span><ReportIssueInlineTable rows={payload.incidentIssues||[]} onSave={onInline}/>{noteFor('incidents')}</div>}
{show('issues')&&<div data-report-region="issues" style={{display:show('issues')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Tồn tại khác và kiến nghị</h3><span className="section-volume">{(payload.otherIssues||issueRows).length} tồn tại</span><ReportIssueInlineTable rows={payload.otherIssues||issueRows} onSave={onInline}/><p>{payload.special?.conclusion||''}</p>{noteFor('issues')}</div>}
{['weekly', 'monthly', 'next-week'].some(show)&&<h3 className="bg-group">Kế hoạch trong kỳ và kỳ tới</h3>}
{show('weekly')&&<div data-report-region="weekly" style={{display:show('weekly')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Kế hoạch tuần của bộ phận</h3><span className="section-volume">{payload.weekly?.length||0} kế hoạch</span><ReportInlineTable full={exporting} rows={payload.weekly||[]} kind="PLAN" onSave={onInline}/>{noteFor('weekly')}</div>}
{show('monthly')&&<div data-report-region="monthly" style={{display:show('monthly')?undefined:'none'}} className="panel-card"><h3 className="region-heading">Kế hoạch tháng của bộ phận</h3><span className="section-volume">{payload.monthly?.length||0} kế hoạch</span><ReportInlineTable full={exporting} rows={payload.monthly||[]} kind="PLAN" onSave={onInline}/>{noteFor('monthly')}</div>}
{show('next-week')&&<div data-report-region="next-week" style={{display:show('next-week')?undefined:'none'}} className="panel-card"><h3 className="region-heading">{windowTitle}</h3><span className="section-volume">{analysisData.nextWeekPlan.length} nội dung · {analysisData.nextWeekPlan.filter(r=>r.carry).length} chuyển tiếp</span>{showWorkType('next-week','priority')&&<ReportTaskCategory rows={payload.nextWeekPlan||[]} title={TASK_WORK_TYPE_OPTIONS[0].label} nextWeek onSave={onInline}/>} {showWorkType('next-week','long-term')&&<ReportTaskCategory rows={payload.nextWeekPlan||[]} title={TASK_WORK_TYPE_OPTIONS[1].label} nextWeek onSave={onInline}/>}{noteFor('next-week')}</div>}
</div>
 </div>}
 </div>}
 </div>;
}

function TaskApprovalQueue({items,onEdit,onFilterApproval,managerFilter}:{items:AnyRecord[];onEdit:(row:AnyRecord)=>void;onFilterApproval:()=>void;managerFilter?:string}){const visibleItems=items;const waitingCount=visibleItems.filter(x=>isWaitingManager(x.approvalStatus)).length;return <div className="panel-card approval-queue"><div className="toolbar-line"><div><h3>📌 DANH MỤC XIN PHÊ DUYỆT CỦA QUẢN LÝ</h3><p className="muted">{managerFilter?'Quản lý phê duyệt: '+managerFilter:'Theo bộ lọc hiện tại và phạm vi tài khoản.'}</p></div><button type="button" className="approval-queue-count approval-queue-filter" onClick={onFilterApproval}>CHỜ PHÊ DUYỆT: {waitingCount}</button></div>{visibleItems.length?<div className="approval-queue-list">{visibleItems.map(row=>{const waitingManager=isWaitingManager(row.approvalStatus);const action=waitingManager?'review':'feedback';return <button type="button" key={row.row_no||row.id} className="approval-queue-item" onClick={()=>onEdit({...row,__module:'taskApproval',approvalAction:action})}><span><b>{row.title||'Công việc chưa có tiêu đề'}</b><small>{[row.assignee,row.managerName,row.department].filter(Boolean).join(' · ')}</small><em>{waitingManager?'Việc cần làm: mở Chi tiết giao việc, xem minh chứng, chọn Đánh giá quản lý hiện tại rồi Phê duyệt hoặc Yêu cầu bổ sung.':'Việc cần làm: đọc ý kiến quản lý, bổ sung nội dung/tài liệu và gửi phản hồi.'}</em><ApprovalSteps status={row.approvalStatus} action={action} compact/><em>{row.approvalRequest||row.approvalResponse||'Mở chi tiết giao việc để xem nội dung'}</em></span><Badge value={waitingManager?'CHỜ PHÊ DUYỆT':`CHỜ ${row.assignee||'NHÂN VIÊN'} PHẢN HỒI`}/></button>})}</div>:<div className="empty compact">Chưa có yêu cầu phù hợp với bộ lọc.</div>}</div>}
type SummaryKey='total'|'today'|'week'|'month'|'notStarted'|'inProgress'|'completed'|'overdue'|'pendingApproval'|'carried'|'openIssues';
const summaryLabels:Record<SummaryKey,string>={today:'Đến hạn hôm nay',week:'Tuần',month:'Tháng',total:'Tổng công việc',notStarted:'Chưa bắt đầu',inProgress:'Đang làm',completed:'Đã hoàn thành',overdue:'Quá hạn',pendingApproval:'Chờ phê duyệt / phản hồi',carried:'Chuyển tiếp',openIssues:'Tồn tại mở'};
function summaryDone(value:any){const status=normalize(value).trim();if(status.startsWith('chua '))return false;return ['hoan thanh','da hoan thanh','dong','da khac phuc','hoan tat','da xong'].some(word=>status.includes(word))}
function summaryMatches(row:AnyRecord,key:SummaryKey,today=dayVN()){
 const status=normalize(row.status).trim();
 if(key==='total')return true;
 if(key==='week'||key==='month')return normalize(row.type).trim()===(key==='week'?'tuan':'thang');
 if(key==='today')return !isWorkEnded(status)&&!summaryDone(status)&&text(row.endDate||row.toDate).slice(0,10)===today;
 if(key==='notStarted')return status.includes('chua bat dau')||status==='chua thuc hien'||status==='moi';
 if(key==='inProgress')return status.includes('dang lam')||status.includes('dang thuc hien');
 if(key==='completed')return summaryDone(row.status);
 if(key==='overdue')return status.includes('qua han')||(!summaryDone(status)&&!isWorkEnded(status)&&!!row.endDate&&row.endDate<today);
 if(key==='pendingApproval')return isWaitingManager(row.approvalStatus)||(['da phe duyet','yeu cau bo sung','tu choi'].includes(normalize(row.approvalStatus).trim())&&!row.employeeFeedback);
 if(key==='carried')return status.includes('chuyen tiep');
 return !summaryDone(row.status);
}
function TaskSummaryCards({rows,issues=[],scope='',plan=false,value,onSelect,action,employee=false}:{rows:AnyRecord[];issues?:AnyRecord[];scope?:string;plan?:boolean;value:SummaryKey;onSelect:(key:SummaryKey)=>void;action?:React.ReactNode;employee?:boolean}){
 const keys:SummaryKey[]=['total','notStarted','inProgress','completed','overdue']
 if(plan)keys.push('week','month','carried','openIssues')
 else {keys.push('today');if(!employee)keys.push('pendingApproval')}
 const accents:Record<SummaryKey,string>={total:'#2563eb',notStarted:'#64748b',inProgress:'#ea580c',completed:'#16a34a',overdue:'#dc2626',pendingApproval:'#7c3aed',carried:'#0e7490',openIssues:'#be185d',today:'#0d9488',week:'#2563eb',month:'#4f46e5'}
 const today=dayVN()
 const items=keys.map(key=>({key,color:accents[key],label:plan&&key==='total'?'Tổng kế hoạch':summaryLabels[key],count:(key==='openIssues'?issues:rows).filter(row=>summaryMatches(row,key,today)).length}))
 const details=plan?'Chọn thẻ để lọc kế hoạch.':employee?'Chọn thẻ để lọc công việc.':'Chờ phê duyệt / phản hồi gồm '+rows.filter(r=>isWaitingManager(r.approvalStatus)).length+' chờ quản lý và '+rows.filter(r=>summaryMatches(r,'pendingApproval',today)&&!isWaitingManager(r.approvalStatus)).length+' chờ nhân viên.'
 return <SummaryStrip label={plan?'Tổng hợp kế hoạch':'Tổng hợp công việc'} items={items} value={value} select={key=>onSelect(key as SummaryKey)} action={action} note={[scope!=='TỔNG THỂ'?scope:'',details].filter(Boolean).join(' · ')}/>
}
function WorkloadPanel({rows}:{rows:AnyRecord[]}){return <div className="panel-card workload-panel"><div className="toolbar-line"><h3>👥 SỐ LƯỢNG CÔNG VIỆC THEO NHÂN VIÊN</h3><small className="muted">Không tính KPI</small></div><DataTable rows={rows} columns={['name','activeCount','completed','overdue','waitingManager','waitingEmployee','totalTasks']} headers={['Nhân viên','Đang làm','Đã hoàn thành','Quá hạn','Chờ quản lý','Chờ phản hồi','Tổng công việc']}/></div>}
function AlertTable({rows,onOpenAlert,onReadAlert,onReadAlertBusyKey,onDismissAlert,dismissedAlertKeys,onFilterManager}:{rows:AnyRecord[];onOpenAlert:(alert:AnyRecord)=>void;onReadAlert:(alert:AnyRecord,read?:boolean)=>void;onReadAlertBusyKey?:string;onDismissAlert:(alert:AnyRecord)=>void;dismissedAlertKeys:string[];onFilterManager:(managerName:string)=>void}){const safeRows=recordArray(rows).filter(x=>actionable(x,dismissedAlertKeys)).sort((a,b)=>alertLevelRank(a.level)-alertLevelRank(b.level)||Number(!!a.isRead)-Number(!!b.isRead)||text(a.date).localeCompare(text(b.date)));
 const [query,search]=useState('')
 const [limit,expand]=useState(12)
 const needle=normalize(query).trim()
 const [category,setCategory]=useState('Tất cả')
 const filtered=needle?safeRows.filter(r=>normalize([r.title,r.kind,r.person,r.managerName,r.instruction,r.level,r.employeeFeedback].join(' ')).includes(needle)):safeRows
 const slices:Record<string,AnyRecord[]>={
  'Tất cả':filtered,'Chưa đọc':filtered.filter(x=>!x.isRead),'Quá hạn':filtered.filter(x=>normalize(x.level).includes('qua han')),
  'Hôm nay':filtered.filter(x=>normalize(x.level).includes('hom nay')),'Chờ duyệt':filtered.filter(x=>isWaitingManager(x.approvalStatus)),'Đã đọc':filtered.filter(x=>x.isRead)
 }
 const list=slices[category]
 return <section className="notice-list" aria-label="Danh sách cảnh báo">
  <div className="notice-facets" role="group" aria-label="Lọc nhanh cảnh báo">{Object.entries(slices).map(([k,items])=><button key={k} type="button" aria-pressed={category===k} onClick={()=>{expand(12);setCategory(k===category?'Tất cả':k)}}>{k}<b>{items.length}</b></button>)}</div>
  <div className="notice-tools">
   <label>Lọc trong kết quả<input type="search" placeholder="Nội dung, nhân viên, quản lý…" value={query} onChange={e=>{search(e.target.value);expand(12)}}/></label>
   <span role="status">{list.length} cảnh báo · {list.filter(r=>!r.isRead).length} chưa đọc</span>
  </div>
  {!list.length&&<p className="muted">Không có cảnh báo phù hợp với bộ lọc.</p>}
  {list.slice(0,limit).map(row=>{
   const key=alertKey(row),busy=onReadAlertBusyKey===key
   const state=approvalLabel(row.approvalStatus||row.contractAlert||row.status||'')
   return <article key={key} className="notice-item" data-kind={alertVisualClass(row)} data-unread={!row.isRead} data-urgent={normalize(row.level).includes('qua han')}>
    <div className="notice-time"><Badge value={row.level}/><small>{formatDate(row.date)}</small><strong>{row.isRead?'Đã đọc':'Chưa đọc'}</strong></div>
    <div className="notice-copy"><small>{row.kind}{state&&state!=='CHƯA YÊU CẦU'&&state!=='—'&&state!==row.level?' · '+state:''}</small>
     <h4>{row.title||'Chưa có tiêu đề'}</h4>
     {row.instruction&&<details><summary>Hướng dẫn xử lý</summary><p>{row.instruction}</p></details>}
     <div className="notice-owner"><span>Nhân viên · {row.person||'—'}</span>
      {row.managerName&&<button type="button" title="Lọc theo quản lý" onClick={()=>onFilterManager(row.managerName)}>Quản lý · {row.managerName}</button>}</div>
     {approvalActionForAlert(row)&&<ApprovalSteps status={row.approvalStatus} action={approvalActionForAlert(row)} compact/>}
     {(row.approvalRequest||row.approvalResponse||row.managerOpinion||row.employeeFeedback)&&<details>
       <summary>Phê duyệt và phản hồi</summary>
       {row.approvalRequest&&<p>Đề nghị · {row.approvalRequest}</p>}
       {row.approvalResponse&&<p>Ý kiến quản lý · {row.approvalResponse}</p>}
       {row.managerOpinion&&<p>Ý kiến mới · {row.managerOpinion}</p>}
       <p>Phản hồi · {row.employeeFeedback||'Chưa có'}</p>
     </details>}
    </div>
    <div className="notice-actions">
     <button type="button" onClick={()=>onOpenAlert(row)}>Mở và xử lý</button>
     <details className="alert-more"><summary aria-label={'Tác vụ khác · '+row.title}>•••</summary>
     <button type="button" disabled={busy} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onReadAlert(row,!row.isRead)}}>{busy?'Đang lưu…':row.isRead?'Đánh dấu chưa đọc':'Đánh dấu đã đọc'}</button>
     <button type="button" onClick={()=>onDismissAlert(row)}>Ẩn trên thiết bị</button></details>
    </div>
   </article>
  })}
  {limit<list.length&&<button type="button" className="edit-btn" onClick={()=>expand(n=>n+12)}>Xem thêm · còn {list.length-limit}</button>}
 </section>}


function leaveNumber(value:any){const number=Number(value||0);return Number.isInteger(number)?String(number):number.toFixed(1);}
function LeavePlanningPanel({rows,summary,meta}:{rows:AnyRecord[];summary:AnyRecord;meta:AnyRecord}){
 return <div className="panel-card leave-planning-panel"><div className="toolbar-line leave-planning-heading"><div><h3>PHÂN BỔ NGHỈ PHÉP THEO BỘ PHẬN</h3><p className="muted">Kỳ theo dõi {meta.currentMonthLabel||'hiện tại'} · còn {meta.monthsRemaining||0} tháng (tính cả tháng hiện tại). Mốc tham chiếu: tối đa 1 ngày/người/tháng để nhận diện bộ phận cần ưu tiên bố trí.</p></div><span className="leave-plan-period">Năm {meta.year||new Date().getFullYear()}</span></div><div className="summary-cards leave-planning-summary"><div><b>{summary.activeEmployees||0}</b><span>Nhân sự đang làm</span></div><div><b>{summary.employeesWithLeaveRemaining||0}</b><span>Nhân sự còn phép</span></div><div><b>{leaveNumber(summary.remaining)}</b><span>Tổng ngày còn lại</span></div><div><b>{leaveNumber(summary.averageDaysPerMonth)}</b><span>Ngày cần bố trí/tháng</span></div><div><b>{summary.departmentsNeedingPlan||0}</b><span>Bộ phận còn phép</span></div><div><b>{summary.highPriorityDepartments||0}</b><span>Bộ phận ưu tiên cao</span></div></div><div className="table-wrap leave-planning-table"><table><thead><tr><th>Bộ phận</th><th>Nhân sự đang làm</th><th>Còn phép</th><th>Ngày phép còn lại</th><th>Tối thiểu nghỉ/tháng</th><th>Bình quân ngày/tháng</th><th>Áp lực tham chiếu</th><th>Cảnh báo / đề xuất</th></tr></thead><tbody>{rows.length?rows.map((row,index)=><tr key={row.department||index} className={row.warningLevel==='CAO'?'leave-plan-high':row.warningLevel==='CẦN LẬP KẾ HOẠCH'?'leave-plan-warn':''}><td><b>{row.department||'Chưa xác định'}</b><details className="leave-staff-details"><summary>Xem nhân sự</summary><div>{(row.staff||[]).length?(row.staff||[]).map((person:AnyRecord,personIndex:number)=><span key={person.id||person.name||personIndex}>{person.name} · {leaveNumber(person.leaveRemaining)} ngày</span>):<small>Không có nhân sự đang làm</small>}</div></details></td><td>{row.activeEmployees||0}</td><td>{row.employeesWithLeaveRemaining||0} người</td><td className="leave-number">{leaveNumber(row.remainingDays)} ngày</td><td>{row.minimumEmployeesPerMonth||0} người</td><td className="leave-number">{leaveNumber(row.averageDaysPerMonth)} ngày</td><td><span className={`leave-plan-badge ${row.warningLevel==='CAO'?'high':row.warningLevel==='CẦN LẬP KẾ HOẠCH'?'warn':'ok'}`}>{row.warningLevel}</span><small className="leave-plan-ratio">{leaveNumber((row.pressureRatio||0)*100)}% công suất tham chiếu</small></td><td><b>{row.warningMessage}</b></td></tr>):<tr><td colSpan={8} className="empty-cell">Chưa có dữ liệu phân bổ nghỉ phép.</td></tr>}</tbody></table></div></div>;
}
function StaffDirectoryTable({rows,onEdit,onRemove}:{rows:AnyRecord[];onEdit?:(row:AnyRecord)=>void;onRemove?:(row:AnyRecord)=>void}){return <div className="table-wrap staff-directory-table"><table><thead><tr><th>Mã NV</th><th>Họ và tên</th><th>Bộ phận</th><th>Chức vụ</th><th>Số điện thoại</th><th>Ngày ký HĐ</th><th>Ngày hết hạn HĐ</th><th>Cảnh báo HĐ</th><th>Phép năm</th><th>Đã nghỉ</th><th>Còn lại</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{rows.length?rows.map((row,index)=><tr key={row.row_no||row.id||index}><td>{row.id||'—'}</td><td>{row.name||'—'}</td><td>{row.department||'—'}</td><td><b>{row.position||'—'}</b></td><td>{row.phone||'—'}</td><td>{formatDate(row.contractStartDate)}</td><td>{formatDate(row.contractEndDate)}</td><td><Badge value={row.contractAlert}/></td><td className="leave-number">{row.annualLeaveEntitlement||0} ngày</td><td className="leave-number">{row.leaveTaken||0} ngày</td><td className={Number(row.leaveRemaining||0)<=0?'leave-number text-danger':'leave-number text-ok'}>{row.leaveRemaining||0} ngày</td><td>{row.status||'—'}</td><td className="actions-cell">{onEdit&&<><button className="edit-btn" onClick={()=>onEdit(row)}>SỬA</button><button className="leave-btn" onClick={()=>onEdit({...row,__leaveEntry:true})}>+ NGHỈ PHÉP</button></>}{onRemove&&<button className="danger" onClick={()=>onRemove(row)}>XÓA</button>}</td></tr>):<tr><td colSpan={13} className="empty-cell">Chưa có dữ liệu nhân sự.</td></tr>}</tbody></table></div>}

function kpiRankTextColor(color:any){const value=text(color).toLowerCase();return ['#f59e0b','#fbbf24','#facc15','#eab308'].includes(value)?'#172033':'#fff';}
function kpiScoreClass(value:any){const number=Number(value)||0;return number>0?'kpi-score-positive':number<0?'kpi-score-negative':'kpi-score-zero';}
function kpiScoreText(value:any,showPlus=false){const number=Number(value)||0;return showPlus&&number>0?`+${number}`:String(number);}
function KpiConversionTable({rules,onEdit}:{rules:AnyRecord[];onEdit?:(row:AnyRecord)=>void}){return <div className="table-wrap kpi-conversion-table"><table><thead><tr><th>STT</th><th>XẾP LOẠI</th><th>TỪ ĐIỂM</th><th>ĐẾN ĐIỂM</th><th>MÀU</th></tr></thead><tbody>{rules.length?rules.map((rule,index)=><tr key={rule.row_no||rule.ranking||index}><td>{rule.order||index+1}</td><td><b>{rule.ranking||'—'}</b></td><td>{rule.min}</td><td>{rule.max}</td><td><span className="kpi-color-chip" style={{backgroundColor:rule.color||'#6C757D',color:kpiRankTextColor(rule.color)}}>{rule.color||'—'}</span></td></tr>):<tr><td colSpan={5} className="empty-cell">Chưa có cấu hình quy đổi KPI.</td></tr>}</tbody></table></div>}

function KpiRulesModal({rules,onClose,onSaved}:{rules:AnyRecord[];onClose:()=>void;onSaved:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const element=dialog.current;const overflow=document.body.style.overflow;element?.showModal();document.body.style.overflow='hidden';return()=>{element?.close();document.body.style.overflow=overflow;};},[]);
 return <dialog ref={dialog} className="kpi-rules-modal" aria-labelledby="kpi-rules-title" onCancel={onClose}><div className="kpi-rules-heading"><div><h2 id="kpi-rules-title">⚙ CẤU HÌNH QUY ĐỔI ĐIỂM → XẾP LOẠI</h2><p>Cả KPI và Báo cáo cùng sử dụng cấu hình này.</p></div><button type="button" className="edit-btn" onClick={onClose}>× Đóng</button></div><KpiRuleEditor rules={rules} onSaved={onSaved}/></dialog>;
}

function KpiRuleEditor({rules,onSaved}:{rules:AnyRecord[];onSaved:()=>void}){
 const [items,setItems]=useState<AnyRecord[]>(()=>rules.map((rule,index)=>({...rule,order:rule.order||index+1,color:rule.color||'#6C757D',status:rule.status||'Hoạt động'})));
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');

 const update=(index:number,key:string,value:any)=>setItems(current=>current.map((item,position)=>position===index?{...item,[key]:value}:item));
 const add=()=>setItems(current=>[...current,{order:current.length+1,ranking:'',min:0,max:0,color:'#6C757D',status:'Hoạt động'}]);
 const remove=(index:number)=>setItems(current=>current.filter((_,position)=>position!==index).map((item,position)=>({...item,order:position+1})));
 async function save(){
  setMessage('');setError('');const sorted:AnyRecord[]=items.map(item=>({...item,min:Number(item.min),max:Number(item.max)})).sort((a,b)=>a.min-b.min);
  if(!items.length){setError('Phải có ít nhất một mức xếp loại KPI.');return;}
  if(items.some(item=>!text(item.ranking).trim()||!text(item.min).trim()||!text(item.max).trim()||!Number.isFinite(Number(item.min))||!Number.isFinite(Number(item.max))||Number(item.max)<Number(item.min))){setError('Mỗi mức phải có tên và khoảng điểm hợp lệ.');return;}
  for(let index=1;index<sorted.length;index++){if(Number(sorted[index].min)<=Number(sorted[index-1].max)){setError(`Khoảng điểm KPI bị chồng lấn giữa “${sorted[index-1].ranking}” và “${sorted[index].ranking}”.`);return;}}
  setBusy(true);try{const response=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'rule',op:'save_rules',rows:items.map((item,index)=>({...item,order:index+1}))})});const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Không lưu được quy đổi KPI.');setMessage('Đã lưu cấu hình quy đổi điểm và tự cập nhật bảng KPI.');onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Không lưu được quy đổi KPI.');}finally{setBusy(false);}
 }
 return <div className="kpi-rule-editor"><div className="kpi-rule-editor-note">Các khoảng điểm không được chồng lấn. Ví dụ: TỐT 95–109.99 thì KHÁ phải kết thúc tối đa 94.99.</div>{error&&<div className="validation-alert" role="alert">⚠ {error}</div>}{message&&<div className="success-box" role="status">✓ {message}</div>}<div className="table-wrap kpi-rule-editor-table"><table><thead><tr><th>STT</th><th>XẾP LOẠI</th><th>TỪ ĐIỂM</th><th>ĐẾN ĐIỂM</th><th>MÀU</th><th>XÓA</th></tr></thead><tbody>{items.length?items.map((item,index)=><tr key={item.row_no||`new-${index}`}><td>{index+1}</td><td><input value={text(item.ranking)} onChange={e=>update(index,'ranking',e.target.value)} placeholder="XUẤT SẮC"/></td><td><input type="number" step="0.01" value={text(item.min)} onChange={e=>update(index,'min',e.target.value)}/></td><td><input type="number" step="0.01" value={text(item.max)} onChange={e=>update(index,'max',e.target.value)}/></td><td><label className="kpi-color-input"><input type="color" value={/^#[0-9a-f]{6}$/i.test(text(item.color))?item.color:'#6C757D'} onChange={e=>update(index,'color',e.target.value)}/><code>{item.color||'#6C757D'}</code></label></td><td><button type="button" className="danger" onClick={()=>remove(index)} disabled={busy}>🗑</button></td></tr>):<tr><td colSpan={6} className="empty-cell">Chưa có mức xếp loại.</td></tr>}</tbody></table></div><div className="kpi-rule-editor-actions"><button type="button" className="edit-btn" onClick={add} disabled={busy}>＋ THÊM MỨC</button><button type="button" className="add-btn" onClick={save} disabled={busy}>{busy&&<span className="save-spinner" aria-hidden="true"/>}{busy?'ĐANG LƯU…':'▣ LƯU QUY ĐỔI'}</button></div></div>;
}

function storedKpiRows(rows:AnyRecord[],rules:AnyRecord[]){return rows.map(row=>{const rank=row.rank||row.ranking||'';const details=Array.isArray(row.details)?row.details:(text(row.detail)?text(row.detail).split(' | ').filter(Boolean):[]);const rule=rules.find(item=>sameValue(item.ranking,rank));return {...row,name:row.person||row.name,ranking:rank,rankingColor:row.rankingColor||rule?.color||'#6C757D',base:row.base??100,details};});}
function storedKpiSummary(rows:AnyRecord[]){const total=rows.reduce((sum,row)=>sum+Number(row.total||0),0);return {averageScore:rows.length?Math.round(total/rows.length*10)/10:0,totalScore:total};}
function KpiHistoryPanel({stored,rules,onReload}:{stored:AnyRecord[];rules:AnyRecord[];onReload:()=>void}){
 const groups=useMemo(()=>{const map=new Map<string,AnyRecord>();stored.forEach((row,index)=>{const savedAt=text(row.savedAt||row.date);const key=text(row.snapshotId)||[row.fromDate,row.toDate,row.department,savedAt.slice(0,19)||`legacy-${index}`].join('|');const current=map.get(key)||{key,snapshotId:row.snapshotId||'',fromDate:row.fromDate,toDate:row.toDate,department:row.department,savedAt:row.savedAt||row.date,rows:[]};current.rows.push(row);map.set(key,current);});return [...map.values()].sort((a,b)=>String(b.savedAt||'').localeCompare(String(a.savedAt||'')));},[stored]);
 const [selectedKey,setSelectedKey]=useState('');const [busyKey,setBusyKey]=useState('');const selected=groups.find(group=>group.key===selectedKey)||null;
 async function remove(group:AnyRecord){if(!window.confirm(`Xóa lịch sử KPI kỳ ${formatDate(group.fromDate)} → ${formatDate(group.toDate)}${group.department?` · ${group.department}`:''}?`))return;setBusyKey(group.key);try{const response=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'kpi',op:'delete_report',entries:group.rows.map((row:AnyRecord)=>({sheet:row.sheet,row_no:row.row_no}))})});const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Không xóa được lịch sử KPI.');if(selectedKey===group.key)setSelectedKey('');onReload();}catch(reason){window.alert(reason instanceof Error?reason.message:'Không xóa được lịch sử KPI.');}finally{setBusyKey('');}}
 const detailRows=selected?storedKpiRows(selected.rows,rules):[];const detailSummary=storedKpiSummary(detailRows);
 return <div className="panel-card kpi-history-panel"><div className="toolbar-line"><div><h3>🗂 LỊCH SỬ LƯU KPI</h3><p className="muted">Mỗi lần bấm “LƯU BẢNG KPI” tạo một kỳ riêng. Chọn kỳ để xem đúng chi tiết đã lưu.</p></div><b>{groups.length} kỳ</b></div><div className="table-wrap kpi-history-table"><table><thead><tr><th>KỲ LƯU</th><th>TỪ NGÀY</th><th>ĐẾN NGÀY</th><th>BỘ PHẬN</th><th>SỐ NHÂN SỰ</th><th>ĐIỂM BÌNH QUÂN</th><th>THAO TÁC</th></tr></thead><tbody>{groups.length?groups.map(group=><tr key={group.key} className={selectedKey===group.key?'selected-history-row':''}><td>{group.savedAt?formatDate(group.savedAt):'—'}</td><td>{formatDate(group.fromDate)}</td><td>{formatDate(group.toDate)}</td><td>{group.department||'Tất cả bộ phận'}</td><td>{group.rows.length}</td><td>{storedKpiSummary(group.rows).averageScore.toFixed(1)}</td><td className="actions-cell"><button type="button" className="edit-btn" onClick={()=>setSelectedKey(group.key)}>{selectedKey===group.key?'ĐANG XEM':'XEM CHI TIẾT'}</button><button type="button" className="add-btn" onClick={()=>exportKpiExcel(storedKpiRows(group.rows,rules),storedKpiSummary(group.rows),`KPI_LUU_${formatDate(group.fromDate).replaceAll('/','-')}`)}>⇩ XUẤT EXCEL</button><button type="button" className="danger" onClick={()=>void remove(group)} disabled={busyKey===group.key}>{busyKey===group.key?'ĐANG XÓA…':'XÓA'}</button></td></tr>):<tr><td colSpan={7} className="empty-cell">Chưa có lịch sử KPI được lưu.</td></tr>}</tbody></table></div>{selected&&<div className="kpi-history-detail"><div className="toolbar-line"><div><h4>CHI TIẾT KỲ KPI ĐÃ LƯU</h4><p className="muted">{formatDate(selected.fromDate)} → {formatDate(selected.toDate)} · {selected.department||'Tất cả bộ phận'} · Lưu lúc {formatDate(selected.savedAt)}</p></div><div className="card-actions"><button type="button" className="add-btn" onClick={()=>exportKpiExcel(detailRows,detailSummary,`KPI_LUU_${formatDate(selected.fromDate).replaceAll('/','-')}`)}>⇩ XUẤT EXCEL</button><button type="button" className="filter-reset" onClick={()=>setSelectedKey('')}>ĐÓNG CHI TIẾT</button></div></div><KpiScoreTable rows={detailRows}/></div>}</div>;
}

function KpiDashboardV2({payload,filters,onCreate,onCreateFeedback,onInline,onReload}:{payload:AnyRecord;filters:AnyRecord;onCreate:()=>void;onCreateFeedback:()=>void;onInline:(body:AnyRecord)=>void;onReload:()=>void}){
 const rows=recordArray(payload.rows);const summary=payload.summary||{};const rules=((payload.conversionRules||payload.rules||[]) as AnyRecord[]).slice().sort((a,b)=>Number(a.order||0)-Number(b.order||0));const rankCounts=summary.rankCounts||{};const[showRules,setShowRules]=useState(false);const summaryCards=[['Số nhân viên',summary.staffCount??rows.length,'kpi-card-dark'],['KPI bình quân',summary.averageScore??0,'kpi-card-blue'],['Tổng điểm giao việc',summary.totalTaskScore??0,'kpi-card-teal'],['Tổng điểm bảng kiểm',summary.totalChecklistScore??0,'kpi-card-indigo'],['Tổng điểm vi phạm',summary.totalViolationScore??0,'kpi-card-red']];
 const lowest=rows.slice().sort((a,b)=>Number(a.total||0)-Number(b.total||0))[0];
 return <div className="module-stack kpi-dashboard"><Explorer module="kpi" rows={rows}/><div className="kpi-formula-bar"><b>Cách tính KPI</b> · 100 + điểm giao việc + điểm bảng kiểm + điểm vi phạm <small>(điểm vi phạm được lưu dưới dạng số âm)</small></div><div className="kpi-summary-grid">{summaryCards.map(([label,value,kind])=><div key={String(label)} className={String(kind)}><small>{label}</small><b>{typeof value==='number'?Number(value).toFixed(label==='KPI bình quân'?1:0):value}</b></div>)}</div><div className="kpi-ranking-grid">{rules.map((rule,index)=><div key={rule.ranking||index} style={{backgroundColor:rule.color||'#6C757D',color:kpiRankTextColor(rule.color)}}><b>{rule.ranking||'—'}</b><strong>{rankCounts[rule.ranking]||0}</strong></div>)}</div><div className="panel-card kpi-toolbar"><div><b>{rows.length} nhân sự KPI</b><p className="muted">Đang tính theo khoảng thời gian, bộ phận và nhân viên đã chọn.</p></div><div className="card-actions"><button type="button" className="add-btn" onClick={()=>exportKpiExcel(rows,summary)}>⇩ XUẤT EXCEL</button><button type="button" className="add-btn" onClick={onCreate}>LƯU BẢNG KPI</button><button type="button" className="edit-btn" onClick={onCreateFeedback}>+ GÓP Ý KPI</button><button type="button" className="edit-btn" onClick={()=>setShowRules(value=>!value)}>⚙ {showRules?'ĐÓNG QUY ĐỔI':'QUY ĐỔI XẾP LOẠI'}</button></div></div><KpiScoreTable rows={rows}/><ReportKpiBars rows={rows}/><div className="kpi-total-strip"><div><b>{summary.totalScore??0}</b><span>Tổng điểm KPI toàn bộ</span></div><div><b>{summary.totalTaskScore??0}</b><span>Tổng điểm giao việc</span></div><div><b>{summary.totalChecklistScore??0}</b><span>Tổng điểm bảng kiểm</span></div><div><b>{summary.totalViolationScore??0}</b><span>Tổng điểm vi phạm</span></div><div><b>{summary.averageScore??0}</b><span>Điểm KPI bình quân</span></div></div><div className="panel-card kpi-conclusion"><h3>📌 KẾT LUẬN KPI</h3><ul><li>{payload.conclusion||'Chưa đủ dữ liệu KPI.'}</li><li>Có {rankCounts['XUẤT SẮC']||0} nhân viên xếp loại XUẤT SẮC, {rankCounts['TỐT']||0} nhân viên xếp loại TỐT.</li><li>Điểm thấp nhất: {lowest?`${lowest.name} — ${Number(lowest.total||0).toFixed(1)} điểm.`:'Chưa có dữ liệu.'}</li></ul></div><ReportOpinionEditor opinions={(payload.opinions||[]) as AnyRecord[]} filters={filters} formCode="__KPI_MODULE__" formName="KẾT LUẬN / GÓP Ý CỦA QUẢN LÝ" onSave={onInline}/>{showRules&&<KpiRulesModal rules={rules} onClose={()=>setShowRules(false)} onSaved={()=>{setShowRules(false);onReload();}}/>}<KpiHistoryPanel stored={(payload.stored||[]) as AnyRecord[]} rules={rules} onReload={onReload}/><div className="panel-card"><h3>GÓP Ý KPI ĐÃ LƯU</h3><DataTable rows={(payload.feedback||[]).map((x:AnyRecord)=>x.data?{...x.data,row_no:x.row_no}:x)} columns={['Mã ý kiến','Từ ngày','Đến ngày','Bộ phận','Nhân viên','Nội dung góp ý','Người nhập']} headers={['Mã','Từ','Đến','Bộ phận','Nhân viên','Nội dung','Người nhập']}/></div></div>;
}
function KpiScoreTable({rows}:{rows:AnyRecord[]}){return <div className="table-wrap kpi-score-table"><table><thead><tr><th>NHÂN VIÊN</th><th>BỘ PHẬN</th><th>ĐIỂM GỐC</th><th>GIAO VIỆC</th><th>BẢNG KIỂM</th><th>VI PHẠM</th><th>TỔNG</th><th>XẾP LOẠI</th><th>CHI TIẾT</th></tr></thead><tbody>{rows.length?rows.map((row,index)=><tr key={row.staffId||row.name||index} style={{borderLeft:`6px solid ${row.rankingColor||'#94a3b8'}`}}><td><b>{row.name||'—'}</b><small>{row.position||'—'}</small></td><td>{row.department||'—'}</td><td className="kpi-score-base">{kpiScoreText(row.base)}</td><td className={kpiScoreClass(row.taskScore)}>{kpiScoreText(row.taskScore,true)}</td><td className={kpiScoreClass(row.checklistScore)}>{kpiScoreText(row.checklistScore,true)}</td><td className={kpiScoreClass(row.violationScore)}>{kpiScoreText(row.violationScore)}</td><td className="kpi-total-score">{Number(row.total||0).toFixed(1)}</td><td><span className="kpi-rank-pill" style={{backgroundColor:row.rankingColor||'#6C757D',color:kpiRankTextColor(row.rankingColor)}}>{row.ranking||row.rank||'—'}</span></td><td className="kpi-details-cell">{Array.isArray(row.details)&&row.details.length?<ul>{row.details.map((detail:string,detailIndex:number)=><li key={`${row.staffId||row.name}-${detailIndex}`}>{detail}</li>)}</ul>:<span className="muted">Không có điểm cộng/trừ chi tiết</span>}</td></tr>):<tr><td colSpan={9} className="empty-cell">Không có dữ liệu KPI phù hợp với bộ lọc hiện tại.</td></tr>}</tbody></table></div>}
function KpiDashboard({payload,filters,onCreate,onCreateFeedback,onCreateRule,onEdit,onInline}:{payload:AnyRecord;filters:AnyRecord;onCreate:()=>void;onCreateFeedback:()=>void;onCreateRule:()=>void;onEdit:(row:AnyRecord)=>void;onInline:(body:AnyRecord)=>void}){const rows=recordArray(payload.rows);const summary=payload.summary||{};const rules=((payload.conversionRules||payload.rules||[]) as AnyRecord[]).slice().sort((a,b)=>Number(a.order||0)-Number(b.order||0));const rankCounts=summary.rankCounts||{};const summaryCards=[['Số nhân viên',summary.staffCount??rows.length,'kpi-card-dark'],['KPI bình quân',summary.averageScore??0,'kpi-card-blue'],['Tổng điểm giao việc',summary.totalTaskScore??0,'kpi-card-teal'],['Tổng điểm bảng kiểm',summary.totalChecklistScore??0,'kpi-card-indigo'],['Tổng điểm vi phạm',summary.totalViolationScore??0,'kpi-card-red']];return <div className="module-stack kpi-dashboard"><div className="kpi-formula-bar"><b>Cách tính KPI</b> · 100 + điểm giao việc + điểm bảng kiểm + điểm vi phạm <small>(điểm vi phạm được lưu dưới dạng số âm)</small></div><div className="kpi-summary-grid">{summaryCards.map(([label,value,kind])=><div key={String(label)} className={String(kind)}><small>{label}</small><b>{typeof value==='number'?Number(value).toFixed(label==='KPI bình quân'?1:0):value}</b></div>)}</div><div className="kpi-ranking-grid">{rules.map((rule,index)=><div key={rule.ranking||index} style={{backgroundColor:rule.color||'#6C757D',color:kpiRankTextColor(rule.color)}}><b>{rule.ranking||'—'}</b><strong>{rankCounts[rule.ranking]||0}</strong></div>)}</div><div className="panel-card kpi-toolbar"><div><b>{rows.length} nhân sự KPI</b><p className="muted">Đang tính theo khoảng thời gian, bộ phận và nhân viên đã chọn.</p></div><div className="card-actions"><button type="button" className="add-btn" onClick={()=>exportKpiExcel(rows,summary)}>⇩ XUẤT EXCEL</button><button type="button" className="add-btn" onClick={onCreate}>LƯU BẢNG KPI</button><button type="button" className="edit-btn" onClick={onCreateFeedback}>+ GÓP Ý KPI</button><button type="button" className="edit-btn" onClick={onCreateRule}>⚙ QUY ĐỔI XẾP LOẠI</button></div></div><KpiScoreTable rows={rows}/><ReportKpiBars rows={rows}/><div className="kpi-total-strip"><div><b>{summary.totalScore??0}</b><span>Tổng điểm KPI toàn bộ</span></div><div><b>{summary.totalTaskScore??0}</b><span>Tổng điểm giao việc</span></div><div><b>{summary.totalChecklistScore??0}</b><span>Tổng điểm bảng kiểm</span></div><div><b>{summary.totalViolationScore??0}</b><span>Tổng điểm vi phạm</span></div><div><b>{summary.averageScore??0}</b><span>Điểm KPI bình quân</span></div></div><div className="panel-card kpi-conclusion"><h3>📌 KẾT LUẬN KPI</h3><ul><li>{payload.conclusion||'Chưa đủ dữ liệu KPI.'}</li><li>Có {rankCounts['XUẤT SẮC']||0} nhân viên xếp loại XUẤT SẮC, {rankCounts['TỐT']||0} nhân viên xếp loại TỐT.</li><li>Điểm thấp nhất: {rows.length?`${rows.slice().sort((a,b)=>Number(a.total||0)-Number(b.total||0))[0].name} — ${Number(rows.slice().sort((a,b)=>Number(a.total||0)-Number(b.total||0))[0].total||0).toFixed(1)} điểm.`:'Chưa có dữ liệu.'}</li></ul></div><ReportOpinionEditor opinions={(payload.opinions||[]) as AnyRecord[]} filters={filters} formCode="__KPI_MODULE__" formName="KẾT LUẬN / GÓP Ý CỦA QUẢN LÝ" onSave={onInline}/><div className="panel-card"><div className="toolbar-line"><h3>⚙ CẤU HÌNH QUY ĐỔI ĐIỂM</h3><span className="muted">Giữ nguyên ngưỡng và màu đang lưu trong DM_QUYDOI_KPI.</span></div><KpiConversionTable rules={rules} onEdit={onEdit}/></div><div className="panel-card"><h3>GÓP Ý KPI ĐÃ LƯU</h3><DataTable rows={(payload.feedback||[]).map((x:AnyRecord)=>x.data?{...x.data,row_no:x.row_no}:x)} columns={['Mã ý kiến','Từ ngày','Đến ngày','Bộ phận','Nhân viên','Nội dung góp ý','Người nhập']} headers={['Mã','Từ','Đến','Bộ phận','Nhân viên','Nội dung','Người nhập']}/></div></div>}
const violationStates=['Chưa xử lý','Đang xử lý','Đã xử lý','Đã khắc phục','Từ chối'];
function violationState(value:unknown){
 const key=normalize(text(value)||'Chưa xử lý').trim();
 return violationStates.find(label=>normalize(label)===key)||'Trạng thái khác';
}
function ViolationSummary({rows,value,onChange,scope}:{rows:AnyRecord[];value:string;onChange:(value:string)=>void;scope:string}){
 const counts=new Map<string,number>();
 for(const row of rows){const state=violationState(row.status);counts.set(state,(counts.get(state)||0)+1);}
 const labels=['Tổng vi phạm',...violationStates];
 if(counts.has('Trạng thái khác')||value==='Trạng thái khác')labels.push('Trạng thái khác');
 const colors=['#2563eb','#64748b','#ea580c','#0d9488','#16a34a','#dc2626','#7c3aed']
 const items=labels.map((key,i)=>({key,label:key,count:i===0?rows.length:counts.get(key)||0,color:colors[i]}))
 const types=new Set(rows.map(r=>r.errorName).filter(Boolean)).size
 const points=rows.reduce((a,r)=>a+Math.abs(Number(r.points??r.score)||0),0)
 return <SummaryStrip label="Tổng hợp vi phạm" items={items} value={value} select={onChange} note={scope+' · '+types+' loại lỗi · '+points.toLocaleString('vi-VN')+' điểm trừ'}/>
}
function ViolationDetailPanel({row,onClose}:{row:AnyRecord;onClose:()=>void}){const evidenceId=row.id||row.legacy_id||row.row_no;return <div className="panel-card violation-detail-panel"><div className="toolbar-line"><div><h3>CHI TIẾT LỊCH SỬ GHI NHẬN LỖI ĐỘT XUẤT / VI PHẠM</h3><p className="muted">Kiểm tra đầy đủ nội dung đã ghi nhận trước khi sửa thông tin hoặc biện pháp khắc phục.</p></div><button type="button" className="filter-reset" onClick={onClose}>ĐÓNG CHI TIẾT</button></div><div className="violation-detail-grid"><div><small>Mã ghi nhận</small><b>{row.id||'—'}</b></div><div><small>Ngày vi phạm</small><b>{formatDate(row.date)}</b></div><div><small>Nhân viên</small><b>{row.person||row.name||'—'} {row.staffId?'('+row.staffId+')':''}</b></div><div><small>Bộ phận</small><b>{row.department||'—'}</b></div><div><small>Lỗi vi phạm</small><b>{row.errorName||row.errorId||'—'}</b></div><div><small>Mức độ</small><Badge value={row.level}/></div><div><small>Điểm trừ</small><b>{row.score??row.points??0}</b></div><div><small>Người ghi nhận</small><b>{row.recorder||'—'}</b></div><div className="wide"><small>Ghi chú / nguyên nhân</small><p>{row.note||'—'}</p></div></div><div className="violation-detail-evidence"><div><b>Ảnh minh chứng</b><EvidenceLinks module="violations" legacyId={evidenceId} fallback={row.imageName||row.imageRef} kind="image"/></div><div><b>Tài liệu minh chứng</b><EvidenceLinks module="violations" legacyId={evidenceId} fallback={row.documentName} kind="document"/></div></div></div>}

function View({taskLayout,onReminderDates,module,payload,filters,managerFilter,onCreate,onCreateChecklist,onCreateReminder,onCreateError,onCreateForm,onCreateCriterion,onCreateFeedback,onCreateRule,onEdit,onRemove,onPlanAction,onInline,onOpenAlert,onReadAlert,onReadAlertBusyKey,onDismissAlert,dismissedAlertKeys,onFilterManager,onFilterApproval,onToggleDaily,onReload}:{taskLayout:TaskLayout;onReminderDates:(from:string,to:string)=>void;module:MainModule;payload:AnyRecord;filters:AnyRecord;managerFilter?:string;onCreate:()=>void;onCreateChecklist:(formCode?:string)=>void;onCreateReminder:()=>void;onCreateError:()=>void;onCreateForm:()=>void;onCreateCriterion:()=>void;onCreateFeedback:()=>void;onCreateRule:()=>void;onEdit:(row:AnyRecord)=>void;onRemove:(row:AnyRecord)=>void;onPlanAction:(op:string,row:AnyRecord)=>void;onInline:(body:AnyRecord)=>void;onOpenAlert:(alert:AnyRecord)=>void;onReadAlert:(alert:AnyRecord,read?:boolean)=>void;onReadAlertBusyKey?:string;onDismissAlert:(alert:AnyRecord)=>void;dismissedAlertKeys:string[];onFilterManager:(managerName:string)=>void;onFilterApproval:()=>void;onToggleDaily:(row:AnyRecord,daily:boolean)=>void;onReload:()=>void}){
 const[taskView,setTaskView]=useState<'tasks'|'approvals'|'workload'>('tasks');
 const[taskSummaryFilter,setTaskSummaryFilter]=useState<SummaryKey>('total');
 const[planSummaryFilter,setPlanSummaryFilter]=useState<SummaryKey>('total');
 const[violationFilter,setViolationFilter]=useState('Tổng vi phạm');
 const[violationDetail,setViolationDetail]=useState<AnyRecord|null>(null);
 if(module==='checklists')return <ScriptChecklistView payload={payload} onCreateChecklist={onCreateChecklist} onCreateForm={onCreateForm} onCreateCriterion={onCreateCriterion} onEdit={onEdit} onRemove={onRemove} onReload={onReload}/>;

 if(module==='kpi')return <KpiDashboardV2 payload={payload} filters={filters} onCreate={onCreate} onCreateFeedback={onCreateFeedback} onInline={onInline} onReload={onReload}/>;
 const rows=recordArray(payload.rows);
 const restricted=Boolean(payload.permissions),canManage=!restricted||Boolean(payload.permissions?.canManage);
 const summaryDay=module==='tasks'||module==='plans'?dayVN():'';const taskVisible=module!=='tasks'||taskSummaryFilter==='total'?rows:rows.filter(row=>summaryMatches(row,taskSummaryFilter,summaryDay));
 const planVisible=module!=='plans'||planSummaryFilter==='total'?rows:rows.filter(row=>summaryMatches(row,planSummaryFilter,summaryDay));
 const issueRows=recordArray(payload.issues);
 const planScope=[payload.fixedDepartment||filters.department,payload.fixedPerson||filters.person,filters.type].filter(Boolean).join(' · ')||'TỔNG THỂ';
 if(module==='tasks')return <div className="module-stack"><TaskSummaryCards rows={rows} action={<button className="add-btn" onClick={onCreate}>+ TẠO CÔNG VIỆC MỚI</button>} scope={payload.taskSummary?.scopeName||managerFilter||'TỔNG THỂ'} value={taskSummaryFilter} onSelect={key=>{setTaskSummaryFilter(key);setTaskView('tasks')}}/><div className="task-view-tabs" role="tablist" aria-label="Chọn vùng hiển thị giao việc"><button type="button" className={taskView==='tasks'?'active':''} onClick={()=>setTaskView('tasks')}>Danh sách việc</button><button type="button" className={taskView==='approvals'?'active':''} onClick={()=>setTaskView('approvals')}>Xin phê duyệt</button><button type="button" className={taskView==='workload'?'active':''} onClick={()=>setTaskView('workload')}>Khối lượng</button></div>{taskView==='approvals'&&<TaskApprovalQueue items={payload.approvalItems||[]} managerFilter={managerFilter} onEdit={onEdit} onFilterApproval={onFilterApproval}/>} {taskView==='tasks'&&<QuickPreview module="tasks" rows={taskVisible}/>}{taskView==='tasks'&&!taskVisible.length&&<div className="empty compact">Không có công việc thuộc nhóm đã chọn.</div>}{taskView==='tasks'&&!['board','list'].includes(taskLayout)&&<TaskDisplay layout={taskLayout} rows={taskVisible} edit={onEdit}/>}{taskView==='tasks'&&taskLayout==='board'&&<TaskDeadlineBoard rows={taskVisible} onEdit={onEdit} onCreate={onCreate}/>} {taskView==='tasks'&&taskLayout==='list'&&<div className="task-list">{taskVisible.map(row=><article className="task-card" key={row.row_no}><TaskCardHeading row={row}/><div className="task-meta"><span><b>Mức ưu tiên</b>{row.priority||'—'}</span><span><b>Từ ngày</b>{formatDate(row.startDate)}</span><span><b>Đến ngày</b>{formatDate(row.endDate)}</span><span className="manager-opinion-text"><b>Ý kiến quản lý</b>{row.managerOpinion||'—'}</span></div><div className="task-approval-detail"><div><b>PHÊ DUYỆT / XIN PHÊ DUYỆT</b><Badge value={approvalLabel(row.approvalStatus)}/></div><small>Quản lý: {row.managerName||'Chưa chọn'}</small>{row.approvalRequest&&<p><b>Nội dung xin phê duyệt:</b> {row.approvalRequest}</p>}{row.approvalResponse&&<p><b>Phản hồi quản lý:</b> {row.approvalResponse}</p>}{row.employeeFeedback&&<p><b>Phản hồi nhân viên:</b> {row.employeeFeedback}</p>}</div><div className="task-description"><b>Phương án dự phòng</b><p>{row.backup||'—'}</p></div><div className="evidence-row"><b>Ảnh minh chứng</b><EvidenceLinks module="tasks" legacyId={row.taskId||row.id} fallback={row.imageName} kind="image"/></div><div className="evidence-row"><b>Tài liệu minh chứng</b><EvidenceLinks module="tasks" legacyId={row.taskId||row.id} kind="document"/></div><div className="card-actions"><button className="edit-btn" onClick={()=>onEdit({...row,__module:'taskApproval',approvalAction:'request'})}>XIN PHÊ DUYỆT</button>{isWaitingManager(row.approvalStatus)&&<button className="approval-btn" onClick={()=>onEdit({...row,__module:'taskApproval',approvalAction:'review'})}>PHÊ DUYỆT</button>}{['da phe duyet','yeu cau bo sung','tu choi'].includes(normalize(row.approvalStatus))&&!row.employeeFeedback&&<button className="approval-btn" onClick={()=>onEdit({...row,__module:'taskApproval',approvalAction:'feedback'})}>PHẢN HỒI</button>}<button className="edit-btn" onClick={()=>onEdit(row)}>SỬA / BỔ SUNG</button>{row.canDelete===true?<button className="danger" onClick={()=>onRemove(row)}>XÓA</button>:normalize(row.approvalStatus)==='da phe duyet'?<small className="task-delete-note">Đã phê duyệt · Khóa xóa</small>:<small className="task-delete-note">Xóa không khả dụng cho tài khoản trên tác vụ này</small>}</div></article>)}</div>}{taskView==='workload'&&<WorkloadPanel rows={payload.workload||[]}/>}</div>;
 if(module==='staff')return <div className="module-stack"><QuickPreview module="staff" rows={rows} choose={payload.staffActions?.edit&&payload.staffActions.edit!=='none'?onEdit:undefined}/><div className="panel-card"><div className="toolbar-line"><div><b>{rows.length} nhân viên · {new Set(rows.map(x=>x.department).filter(Boolean)).size} bộ phận · {rows.filter(x=>x.contractAlert).length} cảnh báo hợp đồng</b><p className="muted">Cột Chức vụ là căn cứ xác định người quản lý phê duyệt. Hợp đồng hết hạn trong 10 ngày sẽ cảnh báo trên màn hình chính.</p></div>{payload.staffActions?.create&&payload.staffActions.create!=='none'&&<button className="add-btn" onClick={onCreate}>+ THÊM NHÂN VIÊN</button>}</div></div><div className="summary-cards staff-leave-summary"><div><b>{payload.leaveSummary?.annualLeave||0}</b><span>Tổng phép năm</span></div><div><b>{payload.leaveSummary?.taken||0}</b><span>Đã nghỉ</span></div><div><b>{payload.leaveSummary?.remaining||0}</b><span>Còn lại</span></div></div><LeavePlanningPanel rows={(payload.leavePlan||[]) as AnyRecord[]} summary={payload.leavePlanSummary||{}} meta={payload.leavePlanMeta||{}}/><div className="panel-card"><div className="leave-summary-note"><b>PHÉP NĂM</b><span>Mỗi lần nghỉ, bấm <strong>+ NGHỈ PHÉP</strong> ở đúng nhân sự để nhập ngày và số ngày nghỉ. Hệ thống tự cộng dồn, tính số còn lại và giữ lịch sử.</span></div><StaffDirectoryTable rows={rows} onEdit={payload.staffActions?.edit&&payload.staffActions.edit!=='none'?onEdit:undefined} onRemove={payload.staffActions?.delete&&payload.staffActions.delete!=='none'?onRemove:undefined}/></div></div>;
 if(module==='violations'){
 const visible=violationFilter==='Tổng vi phạm'?rows:rows.filter(row=>violationState(row.status)===violationFilter);
 const scope=[payload.fixedDepartment||filters.department,payload.fixedPerson||filters.person,filters.from&&'Từ '+filters.from,filters.to&&'đến '+filters.to,filters.status].filter(Boolean).join(' · ')||'Trong phạm vi tài khoản';
 return <div className="module-stack"><ViolationSummary rows={rows} value={violationFilter} scope={scope} onChange={value=>{setViolationFilter(value);setViolationDetail(null)}}/><QuickPreview module="violations" rows={visible} choose={setViolationDetail}/>{violationDetail&&visible.some(row=>row.row_no===violationDetail.row_no)&&<ViolationDetailPanel row={violationDetail} onClose={()=>setViolationDetail(null)}/>}<div className="panel-card toolbar-line"><h3>Hồ sơ vi phạm</h3><div className="card-actions">{canManage&&<button className="add-btn red" onClick={onCreate}>+ GHI NHẬN VI PHẠM</button>}{canManage&&<button className="edit-btn" onClick={onCreateError}>+ THÊM DANH MỤC LỖI</button>}</div></div><div className="panel-card"><DataTable rows={visible} columns={['date','person','department','errorName','level','score','status','recorder','note']} headers={['Ngày','Họ tên','Bộ phận','Tên lỗi','Mức độ','Điểm trừ','Trạng thái','Người ghi nhận','Ghi chú']} actionRender={(row)=><button type="button" className="edit-btn" onClick={()=>setViolationDetail(row)}>XEM CHI TIẾT</button>} onEdit={canManage?onEdit:undefined} onRemove={canManage?onRemove:undefined}/></div><div className="panel-card"><h3>Danh mục lỗi vi phạm</h3><DataTable rows={(Array.isArray(payload.errorCatalog)?payload.errorCatalog:[]).map((x:AnyRecord)=>({...x,__module:'violationError'}))} columns={['id','name','department','level','score']} headers={['Mã lỗi','Tên lỗi','Bộ phận','Mức độ','Điểm trừ']} onEdit={canManage?onEdit:undefined} onRemove={canManage?onRemove:undefined}/></div></div>;
 }
 if(module==='plans')return <div className="module-stack"><TaskSummaryCards action={canManage?<button className="add-btn" onClick={onCreate}>+ THÊM KẾ HOẠCH</button>:null} plan rows={rows} issues={issueRows} scope={planScope} value={planSummaryFilter} onSelect={setPlanSummaryFilter}/>{planSummaryFilter!=='openIssues'&&<FoldList115 key={planScope} heading="Danh sách kế hoạch" kind="plan" rows={planVisible} render={row=><>
<h3>{row.content||'Chưa có nội dung'}</h3>
<p>{row.type} · {row.department} · {row.owner} · {row.status}</p>
<p>{row.type==='TUẦN'&&planWeekdayLabel(row.fromDate)} {formatDate(row.fromDate)} → {formatDate(row.toDate)}</p>
{row.description&&<><b>Nội dung / Mô tả</b><Readable115 value={row.description}/></>}
<div className="fold115-fields"><div><b>Kết quả</b><Readable115 value={row.result}/></div><div><b>Ghi chú</b><Readable115 value={row.note}/></div></div>
<div className="evidence-row"><b>Ảnh minh chứng</b><EvidenceLinks module="plans" legacyId={row.id||row.legacy_id||row.row_no} fallback={row.imageName} kind="image"/></div><div className="evidence-row"><b>Tài liệu minh chứng</b><EvidenceLinks module="plans" legacyId={row.id||row.legacy_id||row.row_no} fallback={row.documentName} kind="document"/></div><div className="fold115-actions"><button className="edit-btn" onClick={()=>onEdit(row)}>SỬA</button><button className="edit-btn" onClick={()=>onPlanAction('complete',row)}>HOÀN THÀNH</button><button className="edit-btn" onClick={()=>onPlanAction('carry',row)}>↻ {normalize(row.type).includes('thang')?'THÁNG SAU':'TUẦN SAU'}</button><button className="edit-btn" onClick={()=>onPlanAction('reset',row)}>ĐẶT LẠI</button>{canManage&&<button className="danger" onClick={()=>onRemove(row)}>XÓA</button>}</div></>}/>}
{(planSummaryFilter==='total'||planSummaryFilter==='openIssues')&&<div className="panel-card"><div className="toolbar-line"><h3>Tồn tại / Sự cố / Kiến nghị</h3>{canManage&&<button className="add-btn" onClick={()=>onEdit({__module:'issues',id:'',date:new Date().toISOString().slice(0,10),status:'CHƯA KHẮC PHỤC'})}>+ THÊM TỒN TẠI</button>}</div><FoldList115 kind="issue" heading="Danh sách tồn tại" rows={issueRows.filter(row=>planSummaryFilter!=='openIssues'||summaryMatches(row,'openIssues',summaryDay)).map(x=>({...x,__module:'issues'}))} render={row=><>
<h3>{row.id} · {row.issue}</h3><p>{row.department} · {row.owner} · {row.status} · {formatDate(row.date)} → {formatDate(row.deadline)}</p>
<div className="fold115-fields">{[['Nguyên nhân','cause'],['Khắc phục','action'],['Kiến nghị','recommendation'],['Ghi chú','note']].map(([label,key])=><div key={key}><b>{label}</b><Readable115 value={row[key]}/></div>)}</div>
<div className="fold115-actions"><button className="edit-btn" onClick={()=>onEdit(row)}>Sửa</button><button className="danger" onClick={()=>onRemove(row)}>Xóa</button></div>
</>}/></div>}</div>;
 if(module==='alerts')return <div className="panel-card"><p className="muted">Chọn ••• để đánh dấu đã đọc hoặc ẩn trên thiết bị này.</p><AlertTable rows={rows} onOpenAlert={onOpenAlert} onReadAlert={onReadAlert} onReadAlertBusyKey={onReadAlertBusyKey} onDismissAlert={onDismissAlert} dismissedAlertKeys={dismissedAlertKeys} onFilterManager={onFilterManager}/></div>;
 return <div className="panel-card"><DataTable rows={rows}/></div>;
}

function IndependentReminderPanel({refreshToken,onCreate,onEdit,onRemove,onToggleDaily}:{refreshToken:AnyRecord;onCreate:()=>void;onEdit:(row:AnyRecord)=>void;onRemove:(row:AnyRecord)=>void;onToggleDaily:(row:AnyRecord,daily:boolean)=>void}){
 const[dates,setDates]=useState(monthBounds);const[data,setData]=useState<AnyRecord>({rows:[],staff:[]});const[error,setError]=useState('');const[loading,setLoading]=useState(true);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');fetch('/api/modules?'+new URLSearchParams({module:'reminders',from:dates.from,to:dates.to}),{cache:'no-store',signal:controller.signal}).then(async response=>{const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Không tải được nhắc việc');if(!controller.signal.aborted)setData(result);}).catch(reason=>{if(!controller.signal.aborted){setError(reason.message);setData({rows:[],staff:[]});}}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[dates.from,dates.to,refreshToken]);
 return <>{error&&<div className="error-box">{error}</div>}{loading&&<p role="status">Đang tải nhắc việc...</p>}<ReminderPanel from={dates.from} to={dates.to} onDates={(from,to)=>setDates({from,to})} rows={data.rows||[]} staff={data.staff||[]} statuses={data.options?.statuses||['CHƯA THỰC HIỆN','ĐANG THỰC HIỆN','ĐÃ XONG']} onCreate={onCreate} onEdit={row=>onEdit({...row,__module:'reminders'})} onRemove={row=>onRemove({...row,__module:'reminders'})} onToggleDaily={onToggleDaily}/></>;
}

function reminderStatusGroup(value:any){const key=normalize(value).trim();if(['da xong','da hoan thanh','hoan thanh','done','completed'].includes(key))return 'done';if(['dang thuc hien','dang lam','in progress','in_progress'].includes(key))return 'progress';if(!key||['chua thuc hien','chua bat dau','pending','not started','not_started'].includes(key))return 'start';return 'other';}
const reminderCardLabels=[
 ['total','Tổng nhắc việc'],['start','Chưa thực hiện'],['progress','Đang thực hiện'],['done','Đã xong'],
 ['late','Quá hạn hoàn thành'],['due','Đã đến ngày nhắc'],['daily','Nhắc hàng ngày đang bật']
];
function reminderMatches(row:AnyRecord,key:string,today:string){
 const status=reminderStatusGroup(row.status);
 if(key==='total')return true;
 if(key==='late')return status!=='done'&&Boolean(row.deadline&&row.deadline<today);
 if(key==='due'){const date=row.date||row.endDate;return status!=='done'&&!row.deadline&&Boolean(date&&date<=today);}
 if(key==='daily')return status!=='done'&&enabledFlag(row.daily||row.remindDaily);
 return status===key;
}
function ReminderSummaryCards({rows,includeDaily=true,selected,onSelect,today}:{rows:AnyRecord[];includeDaily?:boolean;selected:string;onSelect:(key:string)=>void;today:string}){
 const colors:Record<string,string>={total:'#2563eb',start:'#64748b',progress:'#ea580c',done:'#16a34a',late:'#dc2626',due:'#0d9488',daily:'#7c3aed'}
 const items=reminderCardLabels.filter(([id])=>includeDaily||id!=='daily').map(([key,label])=>({key,label,color:colors[key],count:rows.filter(row=>reminderMatches(row,key,today)).length}))
 return <SummaryStrip label="Tổng hợp nhắc việc" items={items} value={selected} select={onSelect}/>
}
function ReminderTitleCell({row}:{row:AnyRecord}){return <div className="reminder-title-cell"><strong>{row.title||'Chưa có tiêu đề'}</strong><div>{row.note||row.description||'—'}</div></div>;}
function ReminderPanel({from,to,onDates,rows,onCreate,onEdit,onRemove,onToggleDaily,staff,statuses}:{from:string;to:string;onDates:(from:string,to:string)=>void;rows:AnyRecord[];onCreate:()=>void;onEdit:(row:AnyRecord)=>void;onRemove:(row:AnyRecord)=>void;onToggleDaily:(row:AnyRecord,daily:boolean)=>void;staff:AnyRecord[];statuses:string[]}){const[reminderLayout,setReminderLayout]=useState<'list'|'board'>('list');const[query,setQuery]=useState('');const[person,setPerson]=useState('');const[status,setStatus]=useState('');function showDetail(row:AnyRecord){onEdit({...row,__module:'reminders'});}const[selectedCard,setSelectedCard]=useState('total');const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());const matched=rows.filter(row=>{const hay=normalize([row.title,row.note].filter(Boolean).join(' '));return(!query||hay.includes(normalize(query)))&&(!person||sameValue(row.person,person))&&(!status||sameValue(row.status,status));});const visible=matched.filter(row=>reminderMatches(row,selectedCard,today));return <div className="panel-card reminder-list-panel"><div className="toolbar-line"><small>Ghi chú và nhắc việc không tính KPI.</small><div className="task-layout-switch" role="group" aria-label="Kiểu xem nhắc việc"><button type="button" aria-pressed={reminderLayout==='list'} onClick={()=>setReminderLayout('list')}><LayoutList size={16}/> Danh sách</button><button type="button" aria-pressed={reminderLayout==='board'} onClick={()=>setReminderLayout('board')}><Columns3 size={16}/> Bảng thời hạn</button></div><button className="edit-btn" onClick={onCreate}>+ THÊM NHẮC VIỆC</button></div><div className="reminder-filter-bar" aria-label="Tìm kiếm nhắc việc"><label>Từ ngày<input type="date" value={from} max={to||undefined} onChange={e=>onDates(e.target.value,to)}/></label><label>Đến ngày<input type="date" value={to} min={from||undefined} onChange={e=>onDates(from,e.target.value)}/></label><button type="button" className="filter-reset" onClick={()=>{const month=monthBounds();onDates(month.from,month.to);}}>THÁNG NÀY</button><label>Tìm tiêu đề / ghi chú<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Gõ từ khóa để lọc..." /></label><label>Người liên quan<SmartStaffPicker staff={staff} value={person} onChange={setPerson} placeholder="Gõ tên → lọc → chọn" showPosition/></label><label>Trạng thái<SmartOptionPicker options={statuses} value={status} onChange={setStatus} placeholder="Gõ trạng thái → chọn"/></label>{(query||person||status||selectedCard!=='total')&&<button type="button" className="filter-reset" onClick={()=>{setQuery('');setPerson('');setStatus('');setSelectedCard('total')}}>XÓA LỌC</button>}</div><ReminderSummaryCards rows={matched} selected={selectedCard} onSelect={setSelectedCard} today={today}/>{reminderLayout==='board'?<TaskDeadlineBoard onCreate={onCreate} variant="reminders" rows={visible.map(row=>({...row,endDate:row.date,assignee:row.person,description:'',workType:enabledFlag(row.daily||row.remindDaily)?'↻ NHẮC HÀNG NGÀY':''}))} onEdit={row=>{const selected=visible.find(item=>item.row_no===row.row_no);if(selected)showDetail(selected);}}/>:<FoldList115 rows={visible} kind="reminder" heading="Danh sách nhắc việc" render={detail=><section data-native-actions>
 <div className="task-head reminder-compact-head">
  <div><span className="eyebrow">{detail.person||'Chưa chọn người liên quan'}</span><small className="task-assignment">Người nhắc: {detail.assigner||'—'}</small>
   <h3>{detail.title||'Chưa có tiêu đề'}</h3><WorkMessage kind="reminder" source={detail.sourceId}/></div>
  <div className="badge-stack"><Badge value={detail.status}/>{enabledFlag(detail.daily||detail.remindDaily)&&<span className="task-work-type-badge">↻ NHẮC HÀNG NGÀY</span>}</div>
 </div>
<b>Nội dung / Ghi chú</b><Readable115 value={detail.note||detail.description}/>
 <div className="task-meta reminder-compact-meta">
  <span><b>Ngày nhắc</b>{formatDate(detail.date)}</span>
<span><b>Hạn hoàn thành</b>{formatDate(detail.deadline)}</span><span><b>Người theo dõi</b>{detail.observerNames||'—'}</span>
  <span><b>Chế độ nhắc</b>{enabledFlag(detail.daily||detail.remindDaily)?'Nhắc hàng ngày':'Nhắc theo ngày'}</span>
 </div>


  <div className="reminder-detail-evidence">
   <div><b>Ảnh minh chứng</b><EvidenceLinks module="reminders" legacyId={detail.id||detail.legacy_id||detail.row_no} kind="image"/></div>
   <div><b>Tài liệu minh chứng</b><EvidenceLinks module="reminders" legacyId={detail.id||detail.legacy_id||detail.row_no} kind="document"/></div>
  </div>

<div className="fold115-actions">
<button type="button" className="edit-btn" onClick={()=>showDetail(detail)}>MỞ TÁC VỤ / SỬA</button>
  <button type="button" className="edit-btn" onClick={()=>onToggleDaily(detail,!enabledFlag(detail.daily||detail.remindDaily))}>{enabledFlag(detail.daily||detail.remindDaily)?'TẮT NHẮC HÀNG NGÀY':'BẬT NHẮC HÀNG NGÀY'}</button>
  {detail.canDelete===true&&<button type="button" className="danger reminder-delete-button" onClick={()=>onRemove({...detail,__module:'reminders'})}>XÓA</button>}

 </div>
</section>}/>}</div>;}
 function Performance({rows}:{rows:AnyRecord[]}){return <div className="panel-card"><h3>📊 TỔNG HỢP HIỆU SUẤT NHÂN SỰ — MỐC 100 ĐIỂM</h3><DataTable rows={rows} columns={['name','totalTasks','completed','overdue','excellent','good','fair','poor','bad','total','rank']} headers={['Nhân viên','Tổng CV','Hoàn thành','Quá hạn','Xuất sắc','Tốt','Khá','Chưa đạt','Kém','Tổng điểm','Xếp loại']}/></div>;}

function reportModuleForKind(kind:any){const value=normalize(kind);if(value==='task')return 'tasks';if(value==='issue')return 'issues';return 'plans';}
function reportStatusClass(value:any){const n=normalize(value);if(n.includes('qua han')||n.includes('khong dat')||n.includes('tu choi'))return 'report-status-danger';if(n.startsWith('chua '))return 'report-status-warning';if(n.includes('hoan thanh')||n.includes('da phe duyet')||n.includes('da khac phuc')||n.includes('xuat sac')||n==='tot')return 'report-status-success';if(n.includes('dang')||n.includes('cho phe duyet'))return 'report-status-info';if(n.includes('yeu cau bo sung')||n.includes('chua'))return 'report-status-warning';return 'report-status-neutral'}
function reportStatusOptions(kind:string,current:any){const values=kind==='TASK'?['CHƯA BẮT ĐẦU','ĐANG LÀM','ĐANG THỰC HIỆN','ĐÃ HOÀN THÀNH','HOÀN THÀNH','QUÁ HẠN']:kind==='ISSUE'?['CHƯA XỬ LÝ','ĐANG XỬ LÝ','ĐÃ XỬ LÝ','ĐÃ KHẮC PHỤC','QUÁ HẠN']:['CHƯA BẮT ĐẦU','ĐANG THỰC HIỆN','HOÀN THÀNH','QUÁ HẠN','CHUYỂN TIẾP'];return Array.from(new Set([current,...values].filter(Boolean))) as string[]}
function ReportApprovalCell({row}:{row:AnyRecord}){const approvalStatus=text(row.approvalStatus)||'CHƯA XIN Ý KIẾN';const approvalDecision=text(row.approvalDecision);const managerName=text(row.managerName);const request=text(row.approvalRequest);const response=text(row.approvalResponse||row.managerOpinion||row.qlNote);return <div className="report-approval-cell"><div className="report-approval-status" aria-label="Trạng thái phê duyệt"><Badge value={approvalLabel(approvalStatus)}/></div>{approvalDecision&&approvalDecision!==approvalStatus&&<div className="report-approval-status"><small>Kết quả phê duyệt</small><Badge value={approvalLabel(approvalDecision)}/></div>}{managerName&&<p><b>Lãnh đạo:</b> {managerName}</p>}{request&&<p><b>Nội dung xin:</b> {request}</p>}{response&&<p><b>Ý kiến lãnh đạo:</b> {response}</p>}</div>}
function WorkRegister({rows,onSave,readonly=false}:{rows:AnyRecord[];onSave?:(body:AnyRecord)=>void;readonly?:boolean}){
 const [opened,setOpened]=useState<string[]>([])
 const keyOf=(r:AnyRecord,i:number)=>String(r.taskId||r.id||r.row_no||i)
 const ids=rows.map(keyOf),all=ids.length>0&&ids.every(id=>opened.includes(id))
 return <section className="gb-register">
 <div className="gb-top"><strong>Kết quả thực hiện công việc</strong><span>{rows.length} công việc</span>
 <button type="button" disabled={!ids.length} onClick={()=>setOpened(all?[]:ids)}>{all?'Thu gọn tất cả':'Mở tất cả'}</button></div>
 <div className="gb-row gb-head">{['STT','Công việc','Phụ trách','Hạn','Trạng thái','Đánh giá','Phê duyệt'].map(s=><b key={s}>{s}</b>)}</div>
 {rows.map((r,i)=>{
 const id=ids[i],open=opened.includes(id)
 return <div className="gb-record" key={id}>
 <button className="gb-row" type="button" aria-expanded={open} onClick={()=>setOpened(open?opened.filter(k=>k!==id):[...opened,id])}>
 <span>{open?'▾':'›'} {i+1}</span><strong>{r.title||r.content||'Chưa có tên'}{(r.imageName||r.documentName)?' 📎':''}</strong>
 <span>{r.assignee||r.owner||'—'}</span><span style={{color:r.reportOverdue?'#ad2424':undefined}}>{formatDate(r.endDate||r.toDate)||'—'}</span>
 <span><em style={{background:r.reportDone?'#cdf3e1':r.reportOverdue?'#ffded9':/chưa/i.test(r.status)?'#ffe6ad':'#dcecff'}}>{r.status||'—'}</em></span>
 <span>{r.evalStatus||'—'}</span><span>{r.approvalStatus?approvalLabel(r.approvalStatus):'—'}</span></button>
 {open&&(readonly||!onSave?<div className="gb-description"><div><b>Nội dung</b><p>{r.description||r.content||r.title}</p>
 {(r.imageName||r.documentName)&&<details><summary>Minh chứng</summary>{r.imageName&&<ReportEvidence value={r.imageName} legacyId={r.taskId||r.id||r.legacy_id||r.row_no} module="tasks" kind="image" emptyLabel="Chưa có ảnh"/>}{r.documentName&&<ReportEvidence value={r.documentName} legacyId={r.taskId||r.id||r.legacy_id||r.row_no} module="tasks" kind="document" emptyLabel="Chưa có tài liệu"/>}</details>}</div>
 <div><b>Phản hồi quản lý</b><p>{r.qlNote||r.managerOpinion||r.note||'—'}</p><ReportApprovalCell row={r}/></div></div>:<OriginalWorkTable rows={[r]} kind="TASK" onSave={onSave}/>)}
 </div>})}
 {!rows.length&&<p>Không có công việc trong phạm vi đã chọn.</p>}
 </section>
}
function OriginalWorkTable({rows,kind,onSave}:{rows:AnyRecord[];kind:'PLAN'|'TASK';onSave:(payload:AnyRecord)=>void}){return <div>{kind==='PLAN'&&<p className="report-autosave-hint">Trạng thái, đánh giá và ghi chú được lưu khi rời ô nhập.</p>}<div className="table-wrap"><table className="record-grid report-inline-table period-work"><thead><tr><th>STT</th><th>Người thực hiện / phụ trách</th><th>Tiêu đề / nội dung công việc</th><th>Thời hạn</th><th>Trạng thái công việc</th><th>Đánh giá / kết quả</th><th>Phê duyệt / ý kiến lãnh đạo</th></tr></thead><tbody>{rows.length?rows.map((row,index)=><InlineReportRow key={row.id||row.row_no||index} row={row} kind={kind} index={index} onSave={onSave}/>):<tr><td colSpan={7} className="empty-cell">Chưa có dữ liệu trong khoảng thời gian đã chọn.</td></tr>}</tbody></table></div></div>}
function ReportInlineTable(props:Parameters<typeof OriginalWorkTable>[0]&{full?:boolean}){
 if(props.kind==='TASK'&&!props.full)return <WorkRegister rows={props.rows} onSave={props.onSave}/>
 if(props.kind==='PLAN'&&!props.full)return <FoldList115 heading="Danh sách kế hoạch" kind="plan" rows={props.rows} render={row=><OriginalWorkTable rows={[row]} kind="PLAN" onSave={props.onSave}/>}/>
 return <OriginalWorkTable {...props}/>
}
function InlineReportRow({row,kind,index,onSave}:{row:AnyRecord;kind:'PLAN'|'TASK';index:number;onSave:(payload:AnyRecord)=>void}){const[status,setStatus]=useState(row.status||'');const[evalStatus,setEvalStatus]=useState(row.evalStatus||'');const[note,setNote]=useState(kind==='TASK'?(row.qlNote||row.managerOpinion||row.approvalResponse||row.note||''):(row.note||''));const save=()=>onSave({kind,id:row.id,row_no:row.row_no,planType:row.type,status,evalStatus,note});const title=text(row.title||row.content)||'—';const description=text(row.description);const deadline=row.endDate||row.toDate;const evidenceModule=kind==='TASK'?'tasks':'plans';const evidenceId=row.taskId||row.id||row.legacy_id||row.row_no;return <tr><td data-label="STT">{index+1}</td><td data-label="Người phụ trách"><b>{text(row.assignee||row.owner)||'—'}</b>{row.department&&<small className="report-row-meta">{row.department}</small>}</td><td data-label="Công việc"><div className="report-row-title">{title}</div>{kind==='TASK'&&<div className="report-row-meta">Phân loại: {taskWorkType(row.workType||row['Loại công việc'])}</div>}{description&&description.trim()!==title.trim()&&<div className="report-row-description"><b>Nội dung / Mô tả:</b> {description}</div>}<details className="mc-proof"><summary>Ảnh và tài liệu minh chứng</summary><div className="report-row-evidence"><div><b>Ảnh minh chứng:</b> <ReportEvidence value={row.imageName} legacyId={evidenceId} module={evidenceModule} kind="image" emptyLabel="Chưa có ảnh minh chứng"/></div><div><b>Tài liệu minh chứng:</b> <ReportEvidence value={row.documentName} legacyId={evidenceId} module={evidenceModule} kind="document" emptyLabel="Chưa có tài liệu minh chứng"/></div></div></details></td><td data-label="Thời hạn">{formatDate(deadline)}{(row.startDate||row.fromDate)&&formatDate(row.startDate||row.fromDate)!==formatDate(deadline)?<small className="report-row-meta">Từ {formatDate(row.startDate||row.fromDate)}</small>:null}</td><td data-label="Trạng thái"><select aria-label={"Trạng thái · "+title} className={'report-status-select '+reportStatusClass(status)} value={status} onChange={e=>{if(kind==='TASK'&&employeeCompleted(e.target.value)&&!hasManagerEvaluation(evalStatus)){window.alert(TASK_EVALUATION_WARNING);return;}setStatus(e.target.value);}} onBlur={save}>{reportStatusOptions(kind,status).map(x=><option key={x} value={x}>{x}</option>)}</select></td><td data-label="Đánh giá và kết quả"><div className="report-evaluation-cell">{kind==='TASK'?<select className={'report-status-select '+reportStatusClass(evalStatus)} value={evalStatus} onChange={e=>{setEvalStatus(e.target.value);if(evaluationCompletesTask(e.target.value))setStatus('ĐÃ HOÀN THÀNH');}} onBlur={save}>{['','XUẤT SẮC','TỐT','KHÁ','TRUNG BÌNH','CHƯA ĐẠT','CHƯA ĐẠT_LÀM LẠI','KÉM','QUÁ HẠN'].map(x=><option key={x||'empty'} value={x}>{x||'CHƯA ĐÁNH GIÁ'}</option>)}</select>:<Badge value={text(row.result)||'CHƯA CẬP NHẬT'}/>}<label className="report-inline-note-label">{kind==='TASK'?'Ghi chú / Phản hồi quản lý':'Ghi chú / Kết quả'}<textarea value={note} onChange={e=>setNote(e.target.value)} onBlur={save} placeholder="Nhập nội dung..." /></label></div></td><td data-label="Phê duyệt"><ReportApprovalCell row={row}/></td></tr>}
function ReportNextWeekTable({rows,onSave}:{rows:AnyRecord[];onSave:(payload:AnyRecord)=>void}){return <div><p className="report-autosave-hint">Danh sách lấy từ kế hoạch, giao việc và tồn tại còn mở của kỳ kế tiếp. Trạng thái và ghi chú tự động lưu khi rời khỏi ô nhập.</p><div className="table-wrap"><table className="record-grid report-inline-table report-next-week-table"><thead><tr><th>Nguồn</th><th>Người phụ trách</th><th>Tiêu đề / nội dung công việc</th><th>Bắt đầu</th><th>Hạn</th><th>Trạng thái</th><th>Phê duyệt / ý kiến lãnh đạo</th><th>Ghi chú / kết quả</th></tr></thead><tbody>{rows.length?rows.map((row,index)=><NextWeekReportRow key={row.id||row.row_no||index} row={row} onSave={onSave}/>):<tr><td colSpan={8} className="empty-cell">Chưa có công việc hoặc nội dung cần theo dõi trong kỳ kế tiếp.</td></tr>}</tbody></table></div></div>}
function ReportTaskCategory({rows,title,nextWeek=false,onSave}:{rows:AnyRecord[];title:string;nextWeek?:boolean;onSave:(payload:AnyRecord)=>void}){const matching=rows.filter(row=>taskWorkType(row.workType||row['Loại công việc'])===title);return <section className="report-subsection report-task-category"><h4>{title===TASK_WORK_TYPE_OPTIONS[0].label?'Công việc trọng điểm và đột xuất':'Công việc dài hạn và khác'} · {matching.length}</h4>{!matching.length?<p className="muted">Không phát sinh trong kỳ.</p>:nextWeek?<ReportNextWeekTable rows={matching} onSave={onSave}/>:<ReportInlineTable rows={matching} kind="TASK" onSave={onSave}/>}</section>}
function NextWeekReportRow({row,onSave}:{row:AnyRecord;onSave:(payload:AnyRecord)=>void}){const kind=(row.kind||'PLAN') as 'PLAN'|'TASK'|'ISSUE';const[status,setStatus]=useState(row.status||'');const[note,setNote]=useState(row.note||'');const save=()=>onSave({kind,id:row.id,row_no:row.row_no,planType:row.type,status,note});const title=text(row.title||row.content||row.issue)||'—';const description=text(row.description);const evidenceModule=reportModuleForKind(kind);const evidenceId=reportEvidenceId(row,evidenceModule);return <tr><td data-label="Nguồn"><b>{text(row.source)||'KẾ HOẠCH'}</b><small className="report-row-meta">{text(row.type)}</small></td><td data-label="Người phụ trách">{text(row.assignee||row.owner)||'—'}</td><td data-label="Công việc"><div className="report-row-title">{title}</div><div className="report-row-meta">Phân loại: {taskWorkType(row.workType||row['Loại công việc'])}</div>{description&&description.trim()!==title.trim()&&<div className="report-row-description"><b>Nội dung / Mô tả:</b> {description}</div>}<div className="report-row-evidence"><div><b>Ảnh minh chứng:</b> <ReportEvidence value={row.imageName} legacyId={evidenceId} module={evidenceModule} kind="image" emptyLabel="Chưa có ảnh minh chứng"/></div><div><b>Tài liệu minh chứng:</b> <ReportEvidence value={row.documentName} legacyId={evidenceId} module={evidenceModule} kind="document" emptyLabel="Chưa có tài liệu minh chứng"/></div></div></td><td data-label="Bắt đầu">{formatDate(row.fromDate||row.startDate||row.date)}</td><td data-label="Thời hạn">{formatDate(row.toDate||row.endDate||row.deadline)}</td><td data-label="Trạng thái"><select aria-label={"Trạng thái · "+title} className={'report-status-select '+reportStatusClass(status)} value={status} onChange={e=>{if(kind==='TASK'&&employeeCompleted(e.target.value)&&!hasManagerEvaluation(row.evalStatus)){window.alert(TASK_EVALUATION_WARNING);return;}setStatus(e.target.value);}} onBlur={save}>{reportStatusOptions(kind,status).map(x=><option key={x} value={x}>{x}</option>)}</select></td><td data-label="Phê duyệt"><ReportApprovalCell row={row}/></td><td data-label="Ghi chú và kết quả"><textarea aria-label={"Ghi chú · "+title} className="report-next-week-note" value={note} onChange={e=>setNote(e.target.value)} onBlur={save} placeholder="Nhập ghi chú / kết quả..." /></td></tr>}

function EvidenceLinks({module,legacyId,fallback,kind='all',allowDelete=true,previewImages=false,hideRetry=false,refreshKey=0}:{module:string;legacyId:any;fallback?:any;kind?:'all'|'image'|'document';allowDelete?:boolean;previewImages?:boolean;hideRetry?:boolean;refreshKey?:number}){const[files,setFiles]=useState<AnyRecord[]>([]);const[busy,setBusy]=useState('');const[fileError,setFileError]=useState('');const legacyIds=Array.isArray(legacyId)?legacyId.map(item=>String(item||'')).filter(Boolean):legacyId?[String(legacyId)]:[];const legacyKey=legacyIds.join('|');const load=useCallback(()=>{if(!legacyIds.length){setFiles([]);return Promise.resolve();}return Promise.all(legacyIds.map(id=>listEvidence(module,id))).then(results=>{setFileError('');const unique=new Map<string,AnyRecord>();results.forEach(result=>(result.files||[]).forEach((file:AnyRecord)=>unique.set(String(file.id),file)));setFiles([...unique.values()]);}).catch(error=>setFileError(error instanceof Error?error.message:'Không tải được minh chứng'));},[module,legacyKey]);useEffect(()=>{void load();},[load,fallback,refreshKey]);async function remove(file:AnyRecord){if(!window.confirm('Xóa tệp minh chứng "'+file.file_name+'"?'))return;setBusy(String(file.id));try{const r=await fetch('/api/evidence?id='+encodeURIComponent(String(file.id)),{method:'DELETE'});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error||'Không xóa được tệp');setFiles(current=>current.filter(x=>x.id!==file.id));}catch(error){window.alert(error instanceof Error?error.message:'Không xóa được tệp');}finally{setBusy('');}}const isImageFile=(file:AnyRecord)=>String(file.mime_type||'').startsWith('image/')||/\.(?:jpe?g|png|webp)$/i.test(String(file.file_name||''));
 const visible=files.filter(file=>kind==='all'||(kind==='image'?isImageFile(file):!isImageFile(file)));
 return <span className={'evidence-links'+(previewImages?' report-evidence-gallery':'')}>{fileError&&<span role="alert">{fileError} {!hideRetry&&<button type="button" onClick={()=>void load()}>THỬ LẠI</button>}</span>}{fallback&&(!previewImages||!visible.length)&&(/^https?:\/\//i.test(text(fallback))?<a href={evidenceUrl(text(fallback))} target="_blank" rel="noopener noreferrer">XEM MINH CHỨNG ĐÃ LƯU</a>:<span className="muted">{text(fallback)}</span>)}{visible.map(file=><span className="evidence-item" key={file.id}>{previewImages&&isImageFile(file)
 ?<ReportImageThumbnail url={file.url} name={String(file.file_name||'Ảnh minh chứng')}/>
 :<a href={file.url} target="_blank" rel="noopener noreferrer">{isImageFile(file)?'👁 XEM ẢNH · ':'📎 '}{file.file_name}</a>}
 {allowDelete&&<button type="button" className="evidence-delete" disabled={busy===String(file.id)} onClick={()=>remove(file)}>{busy===String(file.id)?'ĐANG XÓA':module==='tasks'&&isImageFile(file)?'🗑 XÓA ẢNH':'XÓA'}</button>}</span>)}{!fileError&&!fallback&&!visible.length&&<span className="muted no-attachment">Chưa có tệp</span>}</span>;}

function DataTable({rows,columns,headers,onEdit,onRemove,actionRender,cellRender}:{rows:AnyRecord[];columns?:string[];headers?:string[];onEdit?:(row:AnyRecord)=>void;onRemove?:(row:AnyRecord)=>void;actionRender?:(row:AnyRecord)=>React.ReactNode;cellRender?:(row:AnyRecord,column:string)=>React.ReactNode}){const cols=columns||Array.from(new Set(rows.flatMap(x=>Object.keys(x.data||x)))).filter(x=>x!=='row_no'&&x!=='legacy_id'&&x!=='data').slice(0,14);return <Table><thead><tr>{(headers||cols).map((x,i)=><TableHead key={i}>{x}</TableHead>)}{(onEdit||onRemove||actionRender)&&<TableHead>Thao tác</TableHead>}</tr></thead><tbody>{rows.length?rows.map((row,i)=><tr key={row.row_no||row.id||i}>{cols.map((c,index)=><TableCell data-label={headers?.[index]||c} key={c} title={text(row[c]??row.data?.[c])}>{cellRender?.(row,c)??(text(row[c]??row.data?.[c])||'—')}</TableCell>)}{(onEdit||onRemove||actionRender)&&<TableCell data-label="Thao tác" className="actions-cell">{actionRender?.(row)}{onEdit&&<button className="edit-btn" onClick={()=>onEdit(row)}>SỬA</button>}{onRemove&&<button className="danger" onClick={()=>onRemove(row)}>XÓA</button>}</TableCell>}</tr>):<tr><TableCell colSpan={cols.length+Number(Boolean(onEdit||onRemove||actionRender))} className="empty-cell">Chưa có dữ liệu.</TableCell></tr>}</tbody></Table>;}

const cameraFiles=new WeakMap<HTMLInputElement,File[]>();
const evidenceTickets=new WeakMap<File,Map<string,{ticket:string;url:string}>>();
const evidenceTypes:Record<string,string>={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
function normalizedEvidence(file:File){const mime=evidenceTypes[file.name.split('.').pop()?.toLowerCase()||'']||file.type;if(!Object.values(evidenceTypes).includes(mime)||file.size<1||file.size>8*1024*1024)throw Error('Tệp '+file.name+' không đúng định dạng hoặc vượt 8 MB.');return mime===file.type?file:new File([file],file.name,{type:mime,lastModified:file.lastModified})}
const EVIDENCE_CHUNK=2*1024*1024;
const preparedEvidence=new WeakMap<File,File>();
async function evidenceResponse(response:Response){const data=await response.json().catch(()=>({ok:false,error:'HTTP '+response.status}));return {response,data}}
async function evidenceRequest(body:AnyRecord){return evidenceResponse(await fetch('/api/evidence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)}))}
async function evidenceRetry<T>(fn:()=>Promise<T>):Promise<T>{let failure:unknown;for(let n=0;n<3;n++){try{return await fn()}catch(e){failure=e;if(e instanceof Error&&/^HTTP (400|401|403|404|413|422)\b/.test(e.message))throw e;if(n<2)await new Promise(resolve=>setTimeout(resolve,500*(n+1)));}}throw failure}
function evidenceFailure(r:{response:Response;data:AnyRecord},fallback:string){return Error('HTTP '+r.response.status+' · '+(r.data.error||fallback))}
async function uploadEvidence(file:File,module:string,reference:string,original=file){
 const normalized=normalizedEvidence(file),key=module+'|'+reference;let tickets=evidenceTickets.get(original);if(!tickets){tickets=new Map();evidenceTickets.set(original,tickets)}
 let pending=tickets.get(key);
 if(pending){const retry=await evidenceRetry(()=>evidenceRequest({action:'finish',ticket:pending!.ticket}));if(retry.response.ok&&retry.data.ok)return;if(retry.response.status===403){tickets.delete(key);pending=undefined}else if(retry.response.status!==409)throw evidenceFailure(retry,'Không xác nhận được minh chứng')}
 if(!pending){const prepared=await evidenceRetry(async()=>{const r=await evidenceRequest({action:'prepare',module,legacy_id:reference,name:normalized.name,mime:normalized.type,size:normalized.size});if(!r.response.ok||!r.data.ok)throw evidenceFailure(r,'Không tạo được phiên tải');return r});pending={ticket:prepared.data.ticket,url:prepared.data.url};tickets.set(key,pending)}
 // Use the existing signed upload for photos too. Finalization still checks
 // permissions and file metadata. Keep the proxy for networks blocking Storage.
 if(pending.url && (normalized.size>EVIDENCE_CHUNK||normalized.type.startsWith('image/'))){
  try{const direct=new FormData();direct.append('cacheControl','3600');direct.append('',normalized);const sent=await fetch(pending.url,{method:'PUT',headers:{'x-upsert':'false'},body:direct,signal:AbortSignal.timeout(30000)});if(sent.ok||sent.status===409){const done=await evidenceRequest({action:'finish',ticket:pending.ticket});if(done.response.ok&&done.data.ok)return}}catch{/* Same-origin fallback below. */}
 }
 const parts=Math.ceil(normalized.size/EVIDENCE_CHUNK);
 for(let index=0;index<parts;index++){
  const form=new FormData();form.append('action','proxy');form.append('ticket',pending.ticket);form.append('index',String(index));form.append('file',normalized.slice(index*EVIDENCE_CHUNK,(index+1)*EVIDENCE_CHUNK,normalized.type),normalized.name);
  await evidenceRetry(async()=>{const result=await evidenceResponse(await fetch('/api/evidence',{method:'POST',body:form,signal:AbortSignal.timeout(45000)}));if(!result.response.ok||!result.data.ok)throw evidenceFailure(result,'Chưa lưu được phần tệp');return result});
 }
 await evidenceRetry(async()=>{const done=await evidenceRequest({action:parts>1?'assemble':'finish',ticket:pending!.ticket});if(!done.response.ok||!done.data.ok)throw evidenceFailure(done,'Không xác nhận được minh chứng');return done});
}

async function prepareCameraImage(file:File):Promise<File>{
 const limit=3500*1024;
 if(['image/jpeg','image/png','image/webp'].includes(file.type)&&file.size<=limit)return file;
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode().catch(()=>{throw Error('Không đọc được ảnh '+file.name+'. Hãy chọn ảnh JPG hoặc PNG.');});const scale=Math.min(1,1920/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');if(!ctx)throw Error('Không xử lý được ảnh');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const quality of [.85,.7,.5,.35]){const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=limit)return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg',lastModified:file.lastModified});}throw Error('Ảnh quá lớn sau khi giảm dung lượng.');}finally{URL.revokeObjectURL(url)}
}
function CameraPreview({file,onRemove}:{file:File;onRemove:()=>void}){const[url,setUrl]=useState('');useEffect(()=>{const u=URL.createObjectURL(file);setUrl(u);return()=>URL.revokeObjectURL(u)},[file]);return <span className="task-selected-evidence">{url&&<img src={url} alt={file.name}/>}<span>{file.name}</span>{url&&<a className="edit-btn" href={url} target="_blank" rel="noreferrer">XEM ẢNH</a>}<button type="button" className="danger" onClick={onRemove}>XÓA ẢNH</button></span>}
function TaskEvidenceInput({name,accept,multiple=false}:{name:string;accept:string;multiple?:boolean}){
 const input=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null);const[files,setFiles]=useState<File[]>([]);
 function replace(next:File[]){if(input.current)cameraFiles.set(input.current,next);setFiles(next)}
 function add(next:File[]){if(!next.length)return;const combined=multiple?[...(input.current?cameraFiles.get(input.current)||[]:[]),...next]:next.slice(0,1);const unique=combined.filter((file,index)=>combined.findIndex(x=>x.name===file.name&&x.size===file.size&&x.lastModified===file.lastModified)===index);if(unique.length>3){window.alert('Mỗi lần tải tối đa 3 ảnh.');return;}replace(unique)}
 useEffect(()=>{const node=input.current;if(!node)return;const done=()=>setFiles(cameraFiles.get(node)||[]);node.addEventListener('nk-photo-saved',done);return()=>{node.removeEventListener('nk-photo-saved',done);cameraFiles.delete(node)}},[]);
 return <><div className="evidence-capture-actions"><input ref={input} type="file" name={name} accept={accept} multiple={multiple} onChange={event=>{add(Array.from(event.currentTarget.files||[]));event.currentTarget.value=''}}/><button type="button" className="evidence-camera-button" onClick={()=>cameraInput.current?.click()}>📷 CHỤP ẢNH TRỰC TIẾP</button><input ref={cameraInput} className="evidence-camera-input" type="file" accept="image/*" capture="environment" onChange={event=>{add(Array.from(event.currentTarget.files||[]));event.currentTarget.value=''}} aria-label="Chụp ảnh minh chứng trực tiếp"/></div>{files.length>0&&<small>Ảnh chờ lưu: {files.length} · Bấm LƯU DỮ LIỆU.</small>}{files.map((file,index)=><CameraPreview key={file.name+'-'+file.lastModified+'-'+index} file={file} onRemove={()=>replace(files.filter((_,i)=>i!==index))}/>)}</>;
}

function EvidenceDocumentInput(){const input=useRef<HTMLInputElement>(null);const[file,setFile]=useState<File|null>(null);useEffect(()=>{const node=input.current;if(!node)return;const clear=()=>setFile(null);node.addEventListener('nk-document-saved',clear);return()=>node.removeEventListener('nk-document-saved',clear)},[]);return <><input ref={input} type="file" name="evidenceDocumentFile" accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e=>setFile(e.target.files?.[0]||null)}/>{file&&<span className="task-selected-evidence"><span>{file.name} · {(file.size/1024/1024).toFixed(2)} MB · Chờ lưu</span><button type="button" className="danger" onClick={()=>{if(input.current)input.current.value='';setFile(null)}}>BỎ TỆP</button></span>}<small>PDF, DOC, DOCX, XLS, XLSX, tối đa 8 MB. Bấm LƯU DỮ LIỆU để lưu cùng hồ sơ.</small></>}
function EvidenceUpload({multiple=false,reminderRef='',evidenceModule='reminders',refreshKey=0,allowDelete=true}:{multiple?:boolean;reminderRef?:string;evidenceModule?:string;refreshKey?:number;allowDelete?:boolean}){return <div className="form-grid wide evidence-upload"><div className="form-field wide evidence-label"><b>ẢNH MINH CHỨNG</b><TaskEvidenceInput name="evidenceImageFile" accept="image/*" multiple={multiple}/><small>Chọn ảnh hoặc chụp trực tiếp. Ảnh lớn được giảm dung lượng trước khi tải.</small>{reminderRef&&<div className="panel-card"><b>Ảnh đã lưu</b><EvidenceLinks module={evidenceModule} legacyId={reminderRef} kind="image" allowDelete={allowDelete} refreshKey={refreshKey}/></div>}</div><div className="form-field wide evidence-label"><b>TÀI LIỆU MINH CHỨNG</b><EvidenceDocumentInput/>{reminderRef&&<div className="panel-card"><b>Tài liệu đã lưu</b><EvidenceLinks module={evidenceModule} legacyId={reminderRef} kind="document" allowDelete={allowDelete} refreshKey={refreshKey}/></div>}</div></div>;}

export function ChecklistScoringTable({details,change}:{details:AnyRecord[];change:(key:string,value:any)=>void}){
 const update=(index:number,key:string,value:any)=>change('details',details.map((item,position)=>position===index?{...item,[key]:value}:item));
 const [filled,setFilled]=useState<Set<AnyRecord>>(()=>new Set())
 const answered=details.filter(x=>text(x.result).trim()).length
 const blank=details.length-answered
 const errors=details.filter(x=>['khong dat','kem'].includes(normalize(x.result)))
 const missingNotes=errors.filter(x=>!text(x.note).trim()).length
 const undoCount=details.filter(item=>filled.has(item)).length
 function passRemaining(){
  if(!blank)return
  const added=new Set<AnyRecord>()
  const next=details.map(item=>{
   if(text(item.result).trim())return item
   const marked={...item,result:'ĐẠT'}
   added.add(marked)
   return marked
  })
  setFilled(added)
  change('details',next)
 }
 function undo(){
  // Keep any rows manually edited after the quick action.
  change('details',details.map(item=>filled.has(item)?{...item,result:''}:item))
  setFilled(new Set())
 }
 return <div className="nk-scores">
 <div className="score-meter"><b aria-live="polite">Đã chấm {answered}/{details.length} tiêu chí</b>
 <span>{errors.length} không đạt hoặc kém</span>
 {blank>0&&<button type="button" className="quick-pass" onClick={passRemaining}>
  Chấm nhanh Đạt tất cả · {blank} mục chưa chấm
 </button>}
 {undoCount>0&&<button type="button" onClick={undo}>Hoàn tác chấm nhanh · {undoCount}</button>}
 {missingNotes>0&&<button type="button" onClick={e=>{
 const row=e.currentTarget.closest('.nk-scores')?.querySelector<HTMLElement>('article[data-failed="true"][data-missing="true"]')
 row?.scrollIntoView({block:'center'})
 row?.querySelector('textarea')?.focus({preventScroll:true})
 }}>Bổ sung ghi chú lỗi · {missingNotes} ↓</button>}
 <progress aria-label="Tiến độ chấm" max={details.length||1} value={answered}/></div>
 {details.map((item,index)=>{
 const result=normalize(item.result),fail=['khong dat','kem'].includes(result)
 return <article data-failed={fail} data-missing={!result||fail&&!text(item.note).trim()} key={item.criterionCode||item.id||index}>
 <small>{item.group}</small><h3>{index+1}. {item.content}</h3><p>{item.detail}</p>
 <div role="group" aria-label={'Chấm tiêu chí '+(index+1)}>{['ĐẠT','KHÔNG ĐẠT','KHÔNG ÁP DỤNG'].map((v,i)=><button key={v} type="button" aria-pressed={i===1?fail:i===2?['khong ap dung','n/a','na'].includes(result):result==='dat'} onClick={()=>update(index,'result',v)}>{['Đạt','Không đạt','Không áp dụng'][i]}</button>)}</div>
 <textarea rows={1} aria-label={'Ghi chú '+(index+1)} value={item.note||''} onChange={e=>update(index,'note',e.target.value)} placeholder={fail?'Bắt buộc mô tả lỗi':'Ghi chú'}/>
 {normalize(item.allowImage||'Có')!=='khong'&&normalize(item.allowImage||'Có')!=='no'?<label className="checklist-evidence-button">📷 Chụp/Tải ảnh<input type="file" data-checklist-detail-image="true" data-criterion-code={item.criterionCode||item.id||''} accept="image/*" capture="environment" onChange={e=>update(index,'errorImage',e.target.files?.[0]?.name||'')}/></label>:<span>—</span>}{item.errorImage&&<small className="checklist-file-name">{item.errorImage}</small>}
 </article>})}</div>

}

function ManagerEvaluationPanel({form}:{form:AnyRecord}){const evaluation=form.evalStatus||'CHƯA BẮT ĐẦU';return <section className="task-approval-evaluation" aria-labelledby="manager-evaluation-title"><div className="task-approval-evaluation-head"><div><b id="manager-evaluation-title">ĐÁNH GIÁ QUẢN LÝ</b><small>Phần đánh giá được xem và lưu trong thao tác phê duyệt. Lịch sử các cấp quản lý vẫn được giữ trong hồ sơ.</small></div><Badge value={evaluation}/></div><div className="task-approval-evaluation-grid"><div><small>Đánh giá quản lý hiện tại</small><b>{evaluation}</b></div><div><small>Quản lý đánh giá</small><b>{form.evaluationCurrentBy||form.managerName||'—'}</b></div><div><small>Kết quả phê duyệt</small><Badge value={approvalLabel(form.approvalStatus)}/></div><div><small>Thời gian đánh giá</small><b>{formatDate(form.evaluationCurrentAt||form.approvalReviewedAt)}</b></div></div><p className="task-approval-evaluation-note">Khi quản lý chọn <b>ĐÃ PHÊ DUYỆT</b>, <b>YÊU CẦU BỔ SUNG</b> hoặc <b>TỪ CHỐI</b> và bấm lưu, hệ thống mới ghi nhận đánh giá hiện tại và phát cảnh báo tiếp theo.</p></section>}

function TaskApprovalDetails({form}:{form:AnyRecord}){const evidenceId=form.taskId||form.id||form.legacy_id;const history=approvalHistory(form.approvalHistory);return <div className="wide task-approval-record"><div className="task-approval-record-head"><div><b>CHI TIẾT GIAO VIỆC</b><small>Quản lý cần xem toàn bộ nội dung này trước khi phê duyệt hoặc yêu cầu bổ sung.</small></div><Badge value={approvalLabel(form.approvalStatus)}/></div><ApprovalSteps status={form.approvalStatus} action={form.approvalAction}/><ManagerEvaluationPanel form={form}/><div className="task-approval-record-grid"><div><small>Mã công việc</small><b>{form.taskId||form.id||'—'}</b></div><div><small>Người thực hiện</small><b>{form.assignee||'—'}</b></div><div><small>Bộ phận</small><b>{form.department||'—'}</b></div><div><small>Người giao việc</small><b>{form.assigner||'—'}</b></div><div><small>Mức ưu tiên</small><b>{form.priority||'—'}</b></div><div><small>Thời gian</small><b>{formatDate(form.startDate)} → {formatDate(form.endDate)}</b></div><div><small>Trạng thái nhân viên</small><Badge value={form.status}/></div><div><small>Đánh giá quản lý hiện tại</small><Badge value={form.evalStatus}/></div><div><small>Người quản lý hiện tại</small><b>{form.managerName||'—'}</b></div><div><small>Người đánh giá gần nhất</small><b>{form.evaluationCurrentBy||'—'}</b></div></div><div className="task-approval-record-block"><b>Tiêu đề công việc</b><p>{form.title||'—'}</p></div><div className="task-approval-record-block"><b>Nội dung / Mô tả</b><p>{form.description||'—'}</p></div><div className="task-approval-record-block"><b>Phương án dự phòng</b><p>{form.backup||'—'}</p></div><div className="task-approval-record-block"><b>Ghi chú nhân viên</b><p>{form.note||'—'}</p></div><div className="task-approval-record-block manager-opinion-text"><b>Ý kiến quản lý hiện có</b><p>{form.managerOpinion||'—'}</p></div><div className="task-approval-record-block"><b>Nội dung xin phê duyệt</b><p>{form.approvalRequest||'—'}</p></div>{form.approvalResponse&&<div className="task-approval-record-block manager-opinion-text"><b>Phản hồi quản lý trước đó</b><p>{form.approvalResponse}</p></div>}{form.employeeFeedback&&<div className="task-approval-record-block"><b>Phản hồi nhân viên</b><p>{form.employeeFeedback}</p></div>}{history.length>0&&<div className="task-approval-record-block"><b>Lịch sử phê duyệt và đánh giá</b>{history.slice().reverse().map((item,index)=><p key={`${item.at||index}-${index}`}><strong>{item.status||item.action||'Cập nhật'}</strong> · {item.managerName||'Hệ thống'} · {formatDate(item.at)}{item.evaluation?` · Đánh giá: ${item.evaluation}`:''}{item.opinion?` · ${item.opinion}`:''}{item.request?` · Xin phê duyệt: ${item.request}`:''}{item.feedback?` · Phản hồi: ${item.feedback}`:''}</p>)}</div>}<div className="task-approval-record-evidence"><div><b>Ảnh minh chứng</b><EvidenceLinks module="tasks" legacyId={evidenceId} fallback={form.imageName} kind="image"/></div><div><b>Tài liệu minh chứng</b><EvidenceLinks module="tasks" legacyId={evidenceId} fallback={form.documentName} kind="document"/></div></div></div>}

function EditModal({approvalShortcut=false,readOnly=false,conversationId='',conversationLoading=false,conversationError='',module,form,payload,departments,change,error,onClose,onDismissError,onSave,onRequestApproval,onOpenApprovalStatus,onBackToTask,onWorkDeleted,onApprovalChanged,onLeaveEdit,onLeaveRemove}:{approvalShortcut?:boolean;readOnly?:boolean;conversationId?:string;conversationLoading?:boolean;conversationError?:string;module:FormModule;form:AnyRecord;payload:AnyRecord;departments:string[];change:(key:string,value:any)=>void;error?:string;onClose:()=>void;onDismissError:()=>void;onSave:(e:FormEvent)=>void;onRequestApproval:()=>void;onOpenApprovalStatus:()=>void;onBackToTask:()=>void;onWorkDeleted:()=>void;onApprovalChanged:(status:string,evaluation?:string)=>void;onLeaveEdit:(row:AnyRecord,item:AnyRecord)=>void;onLeaveRemove:(row:AnyRecord,item:AnyRecord)=>void}){
 const staff=(payload.staff||[]) as AnyRecord[];
 const assignerDirectory=(payload.assignerDirectory||[]) as AnyRecord[];
 const personalTask=module==='tasks'&&payload.workCreateScope==='self';
 const assignerField=<Field label={module==='reminders'?'Người nhắc':'Người giao việc'} value={form.assigner} onChange={x=>change('assigner',x)}>{module!=='reminders'&&!personalTask&&!form.row_no&&!readOnly?<><SmartStaffPicker staff={assignerDirectory} value={form.assigner||''} onChange={x=>change('assigner',x)} placeholder="Gõ tên quản lý → lọc → chọn" showPosition/><small>Người lập phiếu được ghi riêng theo tài khoản đăng nhập.</small></>:<input readOnly value={form.assigner||'Chưa ghi nhận'}/>}</Field>;
 const observerDirectory=(payload.observerDirectory||[]) as AnyRecord[];
 const observerIds=Array.isArray(form.observerIds)?form.observerIds as string[]:[];
 const observerLabel=(p:AnyRecord)=>[p.name,module==='reminders'?p.position:'',p.department,p.staffCode].filter(Boolean).join(' · ');
 const selectedObservers=observerDirectory.filter(p=>observerIds.includes(p.id));
 const observerField=<Field label="Người theo dõi" value={form.observerNames||''} onChange={()=>{}} wide>{!readOnly&&(!form.row_no||form.canManageObservers===true)&&observerDirectory.length>0?<><SmartMulti options={observerDirectory.map(observerLabel)} value={selectedObservers.map(observerLabel)} onChange={labels=>{change('observerIds',observerDirectory.filter(p=>labels.includes(observerLabel(p))).map(p=>p.id));change('__observersChanged',true);}} placeholder="Gõ tên → chọn người theo dõi (có thể ngoài tổ)"/>{module==='reminders'&&<button type="button" onClick={()=>{change('observerIds',observerDirectory.map(p=>p.id));change('__observersChanged',true)}}>Chọn tất cả tổ trưởng và quản lý</button>}<small>{selectedObservers.map(p=>p.name).join(', ')||'Không bắt buộc. Người chỉ theo dõi không tính KPI.'}</small></>:<span>{form.observerNames||'Chưa có người theo dõi'}</span>}</Field>;
 const forms=(payload.forms||[]) as AnyRecord[];const criteria=(payload.criteria||[]) as AnyRecord[];const errors=(payload.errorCatalog||[]) as AnyRecord[];const allDepartments=[...new Set(departments.length?departments:BASE_DEPARTMENTS)];const title=module==='tasks'?'GIAO VIỆC':module==='taskApproval'?(approvalShortcut?'XIN PHÊ DUYỆT GIAO VIỆC':form.approvalAction==='review'?'PHÊ DUYỆT / ĐÁNH GIÁ GIAO VIỆC':form.approvalAction==='feedback'?'PHẢN HỒI GIAO VIỆC':'XIN PHÊ DUYỆT GIAO VIỆC'):module==='reminders'?'NHẮC VIỆC':module==='staff'?(form.__leaveEntry?(form.__leaveAction==='edit'?'SỬA LẦN NGHỈ PHÉP':'GHI NHẬN NGHỈ PHÉP NĂM'):'NHÂN SỰ'):module==='violations'?'GHI NHẬN LỖI ĐỘT XUẤT / VI PHẠM':module==='violationError'?'DANH MỤC LỖI':module==='plans'?'KẾ HOẠCH':module==='issues'?'TỒN TẠI / KIẾN NGHỊ':module==='reports'?'Ý KIẾN BÁO CÁO':module==='checklists'?'PHIẾU GIÁM SÁT':module==='checklistForm'?'MẪU PHIẾU':module==='checklistCriterion'?'TIÊU CHÍ BẢNG KIỂM':module==='feedback'?'GÓP Ý KPI':'QUY ĐỔI KPI';
 const details=(form.details||[]) as AnyRecord[];const taskStaff=staff.filter(x=>!form.department||normalize(x.department)===normalize(form.department)||normalize(x.name)===normalize(form.assignee||''));const planType=text(form.type||'TUẦN').toUpperCase();const isWeeklyPlan=planType==='TUẦN';const planDateAnchor=form.fromDate||localYmd(new Date());const planWeekday=String(form.weekday||planWeekdayValue(form.fromDate)||planWeekdayValue(planDateAnchor));const planStatusOptions=[...new Set(['CHƯA BẮT ĐẦU','ĐANG LÀM','HOÀN THÀNH','QUÁ HẠN','CHUYỂN TIẾP',text(form.status||'')].filter(Boolean))];const updatePlanType=(value:string)=>{const dates=planDefaultDates(value,form.fromDate||localYmd(new Date()));change('type',value);change('fromDate',dates.from);change('toDate',dates.to);change('weekday',value==='TUẦN'?planWeekdayValue(dates.from):'');};const updatePlanWeekday=(value:string)=>{const date=planDateForWeekday(form.fromDate||localYmd(new Date()),value);change('weekday',value);change('fromDate',date);change('toDate',date);};const updatePlanDate=(value:string)=>{change('fromDate',value);change('toDate',value);change('weekday',planWeekdayValue(value));};const errorLevelOptions=[...new Set([...(payload.options?.errorLevels||['Nhắc nhở','Nhẹ','Trung bình','Nặng']),text(form.level||'')].filter(Boolean))];const issueStatusOptions=[...new Set([...(payload.options?.issueStatuses||['CHƯA KHẮC PHỤC','ĐANG XỬ LÝ','ĐÃ KHẮC PHỤC','QUÁ HẠN']),text(form.status||'')].filter(Boolean))];
 const inline=['tasks','reminders','taskApproval'].includes(module);
 const [mobileTab,setMobileTab]=useState<'details'|'chat'>('details');
 const [canDeleteWork,setCanDeleteWork]=useState(false),[deleteBusy,setDeleteBusy]=useState(false),[deleteError,setDeleteError]=useState('');
 useEffect(()=>{let live=true;setCanDeleteWork(false);setDeleteError('');if(inline&&conversationId){fetch('/api/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'workDeleteContext',id:conversationId})}).then(r=>r.json()).then(r=>{if(live)setCanDeleteWork(r.canDelete===true)}).catch(()=>{});}return()=>{live=false}},[inline,conversationId,form.approvalStatus]);
 async function deleteCurrentWork(){if(!canDeleteWork||deleteBusy||formIsSaving(form)||!conversationId)return;
  if(!window.confirm('Xóa tác vụ này khỏi danh sách của tất cả người liên quan? Hệ thống lưu dấu vết và lịch sử.'))return;
  setDeleteBusy(true);setDeleteError('');try{const r=await fetch('/api/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'deleteWork',id:conversationId})});const j=await r.json();if(!r.ok||!j.ok)throw Error(j.error||'Không xóa được');onWorkDeleted()}catch(e){setDeleteError(e instanceof Error?e.message:'Không xóa được tác vụ')}finally{setDeleteBusy(false)}
 }
 useEffect(()=>{setMobileTab('details')},[conversationId]);
 useEffect(()=>{if(!inline)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old}},[inline]);
 const formRef=useRef<HTMLDivElement>(null);
 const fieldsRef=useRef<HTMLDivElement>(null);
 // Khi chuyển từ Giao việc sang Xin phê duyệt, luôn hiện từ đầu nội dung bên trái.
 // Khung chat bên phải không remount để giữ nội dung đang trao đổi.
 useEffect(()=>{if(fieldsRef.current)fieldsRef.current.scrollTop=0},[module]);
 return <div ref={formRef} data-editor={module} className={'modal-backdrop'+(inline?' work-dialog-backdrop':'')} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className={inline?'work-detail-layout':'work-detail-single'} data-mobile-tab={mobileTab}>{inline&&<header className="work-mobile-header"><div className="work-mobile-title"><strong>{module==='reminders'?'NHẮC VIỆC':module==='taskApproval'?'PHÊ DUYỆT':'GIAO VIỆC'}</strong><button type="button" onClick={onClose} disabled={formIsSaving(form)}>✕ Đóng</button></div><div role="tablist" aria-label="Nội dung tác vụ" className="work-mobile-tabs"><button type="button" role="tab" aria-selected={mobileTab==='details'} onClick={()=>setMobileTab('details')}>Nội dung</button><button type="button" role="tab" aria-selected={mobileTab==='chat'} onClick={()=>setMobileTab('chat')}>Trò chuyện</button></div></header>}<div ref={fieldsRef} className={inline?'work-detail-fields':'work-detail-single-fields'}><form className={'task-form nk-edit nk-'+module} onSubmit={e=>{if(module==='checklists'){const el=e.currentTarget.querySelector('[data-missing=true]');el?.scrollIntoView({block:'center'});e.currentTarget.classList.add('attempted')}onSave(e)}}><div className="work-form-scroll"><fieldset className="nk-work-edit-fieldset" disabled={readOnly}><div className="form-title"><h3>{title}</h3>{module==='tasks'&&<div className="task-work-type-picker" role="group" aria-label="Phân loại công việc"><span>PHÂN LOẠI CÔNG VIỆC *</span><div className="task-work-type-options">{TASK_WORK_TYPE_OPTIONS.map(option=><label key={option.key}><input type="radio" name="task-work-type" value={option.label} checked={selectedTaskWorkType(form.workType||form['Loại công việc'])===option.label} onChange={e=>change('workType',e.target.value)}/>{option.label}</label>)}</div></div>}{!inline&&<button type="button" onClick={onClose} aria-label="Đóng biểu mẫu">×</button>}</div>{readOnly&&<p className="nk-work-readonly-notice" role="status">Bạn được xem và trao đổi tại tác vụ này nhưng không có quyền lưu biểu mẫu.</p>}{error&&<div className="evaluation-warning-backdrop"><div className="validation-alert modal-validation-alert" role="alert" aria-live="assertive"><div className="validation-alert-copy"><strong>{error.startsWith('Hồ sơ đã lưu')?'⚠ ĐÃ LƯU HỒ SƠ · MINH CHỨNG CHƯA HOÀN TẤT':'⚠ KHÔNG THỂ LƯU DỮ LIỆU'}</strong><span>{error}</span><small>{error.startsWith('Hồ sơ đã lưu')?'Ảnh/tài liệu chưa lưu vẫn được giữ trong biểu mẫu. Bấm LƯU DỮ LIỆU & MINH CHỨNG để thử lại.':'Hãy sửa đúng nội dung được cảnh báo rồi bấm lưu lại.'}</small></div><button type="button" className="validation-alert-close" onClick={onDismissError}>ĐÓNG</button></div></div>}
 {module==='staff'&&<div className="form-grid"><Field label="Mã NV" value={form.id} onChange={x=>change('id',x)} required/><Field label="Họ và tên" value={form.name} onChange={x=>change('name',x)} required/><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}><select value={form.department||''} onChange={e=>change('department',e.target.value)}><option value="">Chọn bộ phận</option>{allDepartments.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Chức vụ" value={form.position} onChange={x=>change('position',x)} required><select value={staffPosition(form.position)||text(form.position)} onChange={e=>change('position',e.target.value)} required><option value="">Chọn chức vụ</option>{text(form.position)&&!staffPosition(form.position)&&<option value={text(form.position)} disabled>Chức vụ cũ: {text(form.position)} (cần chuẩn hóa)</option>}{STAFF_POSITIONS.map(position=><option key={position} value={position}>{position}</option>)}</select></Field><Field label="Số điện thoại" value={form.phone} onChange={x=>change('phone',x)}/><Field label="Ngày ký hợp đồng" value={form.contractStartDate} type="date" onChange={x=>change('contractStartDate',x)}/><Field label="Ngày hết hạn hợp đồng" value={form.contractEndDate} type="date" onChange={x=>change('contractEndDate',x)}/><Field label="Số ngày phép năm" value={form.annualLeaveEntitlement} type="number" onChange={x=>change('annualLeaveEntitlement',x)}/><Field label="Trạng thái nhân sự" value={form.status||'Đang làm việc'} onChange={x=>change('status',x)}><select value={staffEmploymentStatus(form.status)||text(form.status)} onChange={e=>change('status',e.target.value)} required>{STAFF_EMPLOYMENT_STATUSES.map(item=><option key={item} value={item}>{item}</option>)}{text(form.status)&&!staffEmploymentStatus(form.status)&&<option disabled value={text(form.status)}>Trạng thái cũ: {text(form.status)}</option>}</select><small>Đã nghỉ việc sẽ khóa tài khoản liên kết nhưng giữ hồ sơ và lịch sử. Khi trở lại phải được quản trị viên kích hoạt lại.</small></Field></div>}{module==='staff'&&form.__leaveEntry&&<div className="wide leave-entry-panel"><div className="leave-entry-heading"><div><b>{form.__leaveAction==='edit'?'SỬA LẦN NGHỈ PHÉP':'GHI NHẬN NGHỈ PHÉP NĂM'}</b><small>Nhập số ngày nghỉ; hệ thống tự cộng dồn và tính số ngày còn lại.</small></div><span>{form.name||'Nhân sự'} · Còn lại: {form.leaveRemaining||0} ngày</span></div><div className="form-grid"><Field label="Từ ngày nghỉ" value={form.leaveDateFrom} type="date" onChange={x=>change('leaveDateFrom',x)} required/><Field label="Đến ngày nghỉ" value={form.leaveDateTo} type="date" onChange={x=>change('leaveDateTo',x)} required/><Field label="Số ngày nghỉ phép" value={form.leaveDays} type="number" onChange={x=>change('leaveDays',x)} required/><Field label="Lý do / ghi chú" value={form.leaveNote} onChange={x=>change('leaveNote',x)} wide><textarea rows={3} value={form.leaveNote||''} onChange={e=>change('leaveNote',e.target.value)} placeholder="Nhập lý do hoặc ghi chú lần nghỉ phép..."/></Field></div>{Array.isArray(form.leaveHistory)&&form.leaveHistory.length>0&&<div className="leave-history-list"><b>LỊCH SỬ NGHỈ PHÉP</b>{form.leaveHistory.slice().reverse().map((item:AnyRecord,index:number)=><div key={item.id||index}><div className="leave-history-main"><span>{formatDate(item.fromDate)} → {formatDate(item.toDate)}</span><strong>{item.days||item.leaveDays||item['Số ngày nghỉ']||0} ngày</strong><small>{item.note||'Không có ghi chú'}</small></div><div className="leave-history-actions"><button type="button" className="edit-btn" disabled={formIsSaving(form)} onClick={()=>onLeaveEdit(form,item)}>SỬA</button><button type="button" className="danger" disabled={formIsSaving(form)} onClick={()=>onLeaveRemove(form,item)}>XÓA</button></div></div>)}</div>}</div>}

 {module==='tasks'&&<div className="form-grid"><Field label="Tiêu đề công việc" value={form.title} onChange={x=>change('title',x)} wide required/><Field label="Nội dung / Mô tả" value={form.description} onChange={x=>change('description',x)} wide><textarea rows={4} value={form.description||''} onChange={e=>change('description',e.target.value)}/></Field><WorkChecklist key={conversationId||form.__workCreateId||"new-work"} threadId={conversationId} draftMode={!form.row_no&&!conversationId} draft={Array.isArray(form.__workChecklistDraft)?form.__workChecklistDraft:[]} onDraftChange={items=>change('__workChecklistDraft',items)} locked={readOnly||formIsSaving(form)||normalize(form.approvalStatus)==='da phe duyet'}/><Field label="Bộ phận / Thuộc bộ phận" value={form.department} onChange={x=>change('department',x)}>{form.lead||personalTask?<><input readOnly value={form.department||''}/><small>Tự đồng bộ theo người phụ trách chính.</small></>:<select value={form.department||''} onChange={e=>change('department',e.target.value)}><option value="">Chọn bộ phận</option>{allDepartments.map(x=><option key={x}>{x}</option>)}</select>}</Field><Field label="Người thực hiện *" value={form.assignee} onChange={x=>change('assignee',x)}>{personalTask?<input readOnly value={form.assignee||form.assigner||''}/>:<><SmartMulti options={staff.filter(x=>staffEmploymentStatus(x.status)==='Đang làm việc').map(x=>x.name)} value={text(form.assignee).split(/[,;|]/).map(x=>x.trim()).filter(Boolean)} onChange={names=>change('assignee',names.join(', '))} placeholder="Chọn người thực hiện"/><small>{form.assignee}</small></>}</Field><Field label="Phụ trách chính" value={form.lead} onChange={x=>change('lead',x)}><select disabled={personalTask} value={form.lead||''} onChange={e=>change('lead',e.target.value)}><option value="">Chọn trong số người thực hiện</option>{text(form.assignee).split(/[,;|]/).map(name=>name.trim()).filter(Boolean).map(name=><option key={name} value={name}>{name}{staff.find(person=>sameValue(person.name,name))?.department?' · '+staff.find(person=>sameValue(person.name,name))?.department:''}</option>)}</select></Field>{assignerField}{observerField}<Field label="Mức độ ưu tiên" value={form.priority||'TRUNG BÌNH'} onChange={x=>change('priority',x)}><select value={form.priority||'TRUNG BÌNH'} onChange={e=>change('priority',e.target.value)}><option>CHẬM</option><option>TRUNG BÌNH</option><option>NHANH</option><option>HOÀN THÀNH</option><option>TRONG TUẦN</option></select></Field><Field label="Từ ngày" value={form.startDate} type="date" onChange={x=>change('startDate',x)}/><Field label="Đến ngày *" value={form.endDate} type="date" onChange={x=>change('endDate',x)}/><Field label="Trạng thái nhân viên" value={form.status||'CHƯA BẮT ĐẦU'} onChange={x=>change('status',x)}><select value={form.status||'CHƯA BẮT ĐẦU'} onChange={e=>change('status',e.target.value)}><option>CHƯA BẮT ĐẦU</option><option>ĐANG LÀM</option><option>ĐÃ HOÀN THÀNH</option><option>QUÁ HẠN</option></select></Field><Field label="Đánh giá quản lý" value={form.evalStatus||'CHƯA BẮT ĐẦU'} onChange={x=>change('evalStatus',x)}><select disabled={personalTask} value={form.evalStatus||'CHƯA BẮT ĐẦU'} onChange={e=>change('evalStatus',e.target.value)}><option>CHƯA BẮT ĐẦU</option><option>XUẤT SẮC</option><option>TỐT</option><option>KHÁ</option><option>CHƯA ĐẠT_LÀM LẠI</option><option>KÉM</option><option>QUÁ HẠN</option></select></Field><Field label="Ghi chú nhân viên" value={form.note} onChange={x=>change('note',x)} wide><textarea rows={7} value={form.note||''} onChange={e=>change('note',e.target.value)} placeholder="Ghi chú của nhân viên..."/></Field><Field label="Ý kiến quản lý" value={form.managerOpinion} onChange={x=>change('managerOpinion',x)} wide><textarea readOnly={personalTask} rows={3} value={form.managerOpinion||''} onChange={e=>change('managerOpinion',e.target.value)} placeholder="Ý kiến hoặc chỉ đạo của quản lý..."/></Field><label className="form-field wide evidence-label">Ảnh minh chứng / Tài liệu minh chứng<TaskEvidenceInput name="evidenceFile" accept="image/jpeg,image/png,image/webp,application/pdf"/><small>Tối đa 8 MB: JPG, PNG, WEBP hoặc PDF. Tài liệu được lưu riêng trong Supabase Storage và hiển thị bên dưới ảnh minh chứng.</small></label></div>}
 {module==='taskApproval'&&<div className="form-grid approval-form"><TaskApprovalDetails form={form}/></div>}
 {module==='reminders'&&<div className="form-grid reminder-editor-grid"><Field label="Tiêu đề nhắc việc" value={form.title} onChange={x=>change('title',x)} wide required/><Field label="Nội dung / Ghi chú" value={form.note} onChange={x=>change('note',x)} wide><textarea rows={5} value={form.note||''} onChange={e=>change('note',e.target.value)}/></Field><WorkChecklist key={conversationId||form.__workCreateId||"new-work"} threadId={conversationId} draftMode={!form.row_no&&!conversationId} draft={Array.isArray(form.__workChecklistDraft)?form.__workChecklistDraft:[]} onDraftChange={items=>change('__workChecklistDraft',items)} locked={readOnly||formIsSaving(form)||normalize(form.approvalStatus)==='da phe duyet'}/>{assignerField}<Field label="Ngày nhắc" value={form.date||form.reminderDate} type="date" onChange={x=>change('date',x)} required/><Field label="Hạn hoàn thành (nếu có)" value={form.deadline} type="date" onChange={x=>change('deadline',x)}/><Field label="Người liên quan (không bắt buộc)" value={form.person} onChange={x=>change('person',x)}><><SmartMulti options={(Array.isArray(payload.reminderRecipients)?payload.reminderRecipients:staff).filter((x:AnyRecord)=>x.name).map((x:AnyRecord)=>x.name)} value={text(form.person).split(/[,;|]/).map(x=>x.trim()).filter(Boolean)} onChange={names=>change('person',names.join(', '))} placeholder="Chọn nhân viên hoặc quản lý"/><small>{form.person||'Để trống: nhắc việc cho chính người lập.'}</small></></Field>{observerField}<Field label="Trạng thái" value={form.status||'CHƯA THỰC HIỆN'} onChange={x=>change('status',x)}><SmartOptionPicker options={payload.options?.reminderStatuses||['CHƯA THỰC HIỆN','ĐANG THỰC HIỆN','ĐÃ XONG']} value={form.status||'CHƯA THỰC HIỆN'} onChange={x=>change('status',x)} placeholder="Gõ trạng thái → chọn"/></Field><label className="form-field daily-reminder-toggle"><span>Nhắc việc hàng ngày</span><span><input type="checkbox" checked={enabledFlag(form.daily||form.remindDaily)} onChange={e=>change('daily',e.target.checked)}/> Lặp mỗi ngày đến khi tắt</span><small>Thông báo hiển thị trong Cảnh báo hôm nay cho đến khi bấm tắt hoặc chuyển sang ĐÃ XONG.</small></label></div>}
 {module==='violations'&&<div className="form-grid violation-form"><h4>1. Thông tin ghi nhận</h4><Field label="Ngày vi phạm" value={form.date} type="date" onChange={x=>change('date',x)} required/><Field label="Nhân viên (*)" value={form.person} onChange={x=>change('person',x)}><SmartStaffPicker staff={staff} value={form.person} onChange={x=>{const s=staff.find(y=>normalize(y.name)===normalize(x));change('person',x);change('staffId',s?.id||'');change('department',s?.department||'')}} placeholder="Gõ tên hoặc mã để lọc"/></Field><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}><select value={form.department||''} onChange={e=>change('department',e.target.value)}><option value="">Chọn bộ phận</option>{allDepartments.map(x=><option key={x}>{x}</option>)}</select></Field><h4>2. Lỗi và mức điểm</h4><Field label="Lỗi vi phạm (*)" value={form.errorId} onChange={x=>change('errorId',x)}><SmartErrorPicker errors={errors} value={form.errorId} selectedName={form.errorName} onClear={()=>{change('errorId','');change('errorName','');change('level','');change('score',0)}} onSelect={er=>{change('errorId',er.id||'');change('errorName',er.name||'');change('level',er.level||'');change('score',er.score||0)}}/></Field><Field label="Mức độ" value={form.level} onChange={x=>change('level',x)}><select value={form.level||''} onChange={e=>change('level',e.target.value)}><option value="">Chọn mức độ</option>{(payload.options?.violationLevels||[]).map((x:string)=><option key={x}>{x}</option>)}</select></Field><Field label="Điểm trừ" value={form.score} type="number" onChange={x=>change('score',x)}/><h4>3. Xác nhận và ghi chú</h4><Field label="Người ghi nhận (*)" value={form.recorder} onChange={x=>change('recorder',x)}><SmartStaffPicker staff={staff} value={form.recorder} onChange={x=>change('recorder',x)} placeholder="Gõ tên → lọc → chọn" showPosition/></Field><Field label="Ghi chú" value={form.note} onChange={x=>change('note',x)} wide><textarea rows={3} value={form.note||''} onChange={e=>change('note',e.target.value)}/></Field><label className="form-field wide evidence-label">Tài liệu / Hình ảnh minh chứng<input type="file" name="evidenceFile" accept="image/jpeg,image/png,image/webp,application/pdf"/><small>Tệp được lưu trong Supabase Storage.</small></label></div>}
 {module==='violationError'&&<div className="form-grid"><div className="catalog-code-preview"><span>Mã lỗi</span><b>{form.id||'Tự sinh khi lưu'}</b><small>Mã lỗi được hệ thống tạo tự động, không cần nhập.</small></div><Field label="Tên lỗi" value={form.name} onChange={x=>change('name',x)} required/><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}><SmartOptionPicker options={allDepartments} value={form.department} onChange={x=>change('department',x)} placeholder="Gõ bộ phận → lọc → chọn"/></Field><Field label="Mức độ" value={form.level||'Nhắc nhở'} onChange={x=>change('level',x)}><SmartOptionPicker options={errorLevelOptions} value={form.level||'Nhắc nhở'} onChange={x=>change('level',x)} placeholder="Gõ mức độ → chọn"/></Field><Field label="Điểm trừ" value={form.score} type="number" onChange={x=>change('score',x)}/><Field label="Ghi chú" value={form.note} onChange={x=>change('note',x)} wide/></div>}
 {module==='plans'&&<div className="form-grid plan-form-grid"><Field label="Loại kế hoạch" value={planType} onChange={updatePlanType}><select disabled={Boolean(form.row_no)} value={planType} onChange={e=>updatePlanType(e.target.value)}><option value="TUẦN">TUẦN</option><option value="THÁNG">THÁNG</option></select></Field>{isWeeklyPlan&&<Field label="Thứ trong tuần" value={planWeekday} onChange={updatePlanWeekday}><select value={planWeekday} onChange={e=>updatePlanWeekday(e.target.value)} required><option value="">-- Chọn Thứ --</option>{PLAN_WEEKDAYS.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select><small>Chọn Thứ; ngày thực hiện sẽ tự động khớp trong tuần chứa ngày hiện tại.</small></Field>}<Field label={isWeeklyPlan?'Ngày thực hiện':'Từ ngày'} value={form.fromDate} type="date" onChange={isWeeklyPlan?updatePlanDate:x=>change('fromDate',x)} required/>{!isWeeklyPlan&&<Field label="Đến ngày" value={form.toDate} type="date" onChange={x=>change('toDate',x)} required/>}{isWeeklyPlan&&<div className="form-field plan-date-preview"><span>Kỳ tuần đã chọn</span><b>{planWeekdayLabel(form.fromDate)||'Chưa chọn Thứ'} · {formatDate(form.fromDate)}</b><small>Thứ được xác định từ ngày, không tạo thêm cột dữ liệu riêng.</small></div>}<Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}><select value={form.department||''} onChange={e=>change('department',e.target.value)}><option value="">Chọn bộ phận</option>{allDepartments.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Nội dung kế hoạch" value={form.content} onChange={x=>change('content',x)} wide required/><Field label="Nội dung / Mô tả" value={form.description} onChange={x=>change('description',x)} wide><textarea rows={4} value={form.description||''} onChange={e=>change('description',e.target.value)}/></Field><Field label="Người phụ trách *" value={form.owner} onChange={x=>change('owner',x)}><SmartStaffPicker staff={staff} value={form.owner} onChange={x=>{const owner=staff.find(y=>normalize(y.name)===normalize(x));change('owner',owner?.name||x);change('department',owner?.department||(!x?'':form.department||''));}} placeholder="Gõ tên → lọc → chọn người phụ trách" showPosition/></Field><Field label="Trạng thái" value={form.status||'CHƯA BẮT ĐẦU'} onChange={x=>change('status',x)}><select value={form.status||'CHƯA BẮT ĐẦU'} onChange={e=>change('status',e.target.value)}>{planStatusOptions.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Kết quả" value={form.result} onChange={x=>change('result',x)} wide/><Field label="Ghi chú" value={form.note} onChange={x=>change('note',x)} wide><textarea rows={3} value={form.note||''} onChange={e=>change('note',e.target.value)}/></Field></div>}
 {module==='issues'&&<div className="form-grid"><Field label="Ngày ghi nhận" value={form.date} type="date" onChange={x=>change('date',x)}/><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}><SmartOptionPicker options={allDepartments} value={form.department} onChange={x=>change('department',x)} placeholder="Gõ bộ phận → lọc → chọn"/></Field><Field label="Tồn tại / Sự cố / Kiến nghị" value={form.issue} onChange={x=>change('issue',x)} wide required/><Field label="Nguyên nhân" value={form.cause} onChange={x=>change('cause',x)} wide/><Field label="Phương án khắc phục" value={form.action} onChange={x=>change('action',x)} wide/><Field label="Người phụ trách" value={form.owner} onChange={x=>change('owner',x)}><SmartStaffPicker staff={staff} value={form.owner} onChange={x=>change('owner',x)} placeholder="Gõ tên → lọc → chọn" showPosition/></Field><Field label="Hạn xử lý" value={form.deadline} type="date" onChange={x=>change('deadline',x)}/><Field label="Trạng thái" value={form.status||'CHƯA KHẮC PHỤC'} onChange={x=>change('status',x)}><SmartOptionPicker options={issueStatusOptions} value={form.status||'CHƯA KHẮC PHỤC'} onChange={x=>change('status',x)} placeholder="Gõ trạng thái → chọn"/></Field><Field label="Kiến nghị" value={form.recommendation} onChange={x=>change('recommendation',x)} wide/><Field label="Ghi chú" value={form.note} onChange={x=>change('note',x)} wide/></div>}
 {module==='checklists'&&<><details open className="nk-admin"><summary>Thông tin giám sát · {form.staffName||'Chọn nhân viên'}</summary><div className="form-grid"><Field label="Ngày giám sát" value={form.date} type="date" onChange={x=>change('date',x)} required/><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}><select value={form.department||''} onChange={e=>change('department',e.target.value)}><option value="">Chọn bộ phận</option>{allDepartments.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Nhân viên được giám sát (*)" value={form.staffName} onChange={x=>change('staffName',x)}><SmartStaffPicker staff={staff} value={form.staffName} department={form.department} onChange={x=>{const s=staff.find(y=>normalize(y.name)===normalize(x));change('staffName',x);change('staffId',s?.id||'');change('department',s?.department||form.department||'')}} placeholder="Gõ tên → lọc → chọn"/></Field><Field label="Người giám sát" value={form.supervisor} onChange={x=>change('supervisor',x)}><SmartStaffPicker staff={staff} value={form.supervisor} onChange={x=>change('supervisor',x)} placeholder="Chọn người giám sát"/></Field><Field label="Phiếu giám sát (*)" value={form.formCode} onChange={x=>change('formCode',x)}><select value={form.formCode||''} onChange={e=>{const selected=forms.find(x=>x.code===e.target.value);change('formCode',e.target.value);change('formName',selected?.name||'');change('department',selected?.department||form.department||'');change('details',criteria.filter(x=>sameValue(x.formCode,e.target.value)).sort((a,b)=>Number(a.order||0)-Number(b.order||0)).map(x=>({criterionCode:x.id,group:x.group,content:x.content,detail:x.detail,order:x.order,allowImage:x.allowImage||'Có',result:'',note:''})))}}><option value="">-- Chọn phiếu --</option>{forms.map((x,index)=><option key={`${x.code||'form'}-${x.row_no||index}`} value={x.code}>{x.code} - {x.name}</option>)}</select></Field><Field label="Khu vực" value={form.area} onChange={x=>change('area',x)}/><Field label="Ca" value={form.shift} onChange={x=>change('shift',x)}><select value={form.shift||''} onChange={e=>change('shift',e.target.value)}><option value="">-- Ca --</option><option>Ca 1</option><option>Ca 2</option><option>Ca 3</option></select></Field><Field label="Ghi chú chung" value={form.note} onChange={x=>change('note',x)} wide><textarea rows={3} value={form.note||''} onChange={e=>change('note',e.target.value)} placeholder="Ghi chú chung"/></Field></div></details><ChecklistScoringTable details={details} change={change}/></>}
 {module==='checklistForm'&&<div className="form-grid"><Field label="Mã phiếu" value={form.code} onChange={x=>change('code',x)} required/><Field label="Tên phiếu" value={form.name} onChange={x=>change('name',x)} required/><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}><select value={form.department||''} onChange={e=>change('department',e.target.value)}><option value="">Chọn bộ phận</option>{allDepartments.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Trạng thái" value={form.status||'Hoạt động'} onChange={x=>change('status',x)}/><Field label="Mô tả" value={form.description} onChange={x=>change('description',x)} wide/></div>}
 {module==='checklistCriterion'&&<div className="form-grid"><Field label="Mã tiêu chí" value={form.id} onChange={x=>change('id',x)} required/><Field label="Mã phiếu" value={form.formCode} onChange={x=>change('formCode',x)}><select value={form.formCode||''} onChange={e=>change('formCode',e.target.value)}><option value="">Chọn phiếu</option>{forms.map(x=><option key={x.code}>{x.code}</option>)}</select></Field><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}><select value={form.department||''} onChange={e=>change('department',e.target.value)}><option value="">Chọn bộ phận</option>{allDepartments.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Nhóm tiêu chí" value={form.group} onChange={x=>change('group',x)}/><Field label="STT" value={form.order} type="number" onChange={x=>change('order',x)}/><Field label="Cho phép hình ảnh" value={form.allowImage||'Có'} onChange={x=>change('allowImage',x)}/><Field label="Nội dung tiêu chí" value={form.content} onChange={x=>change('content',x)} wide required/><Field label="Nội dung chi tiết" value={form.detail} onChange={x=>change('detail',x)} wide><textarea rows={4} value={form.detail||''} onChange={e=>change('detail',e.target.value)}/></Field><Field label="Trạng thái" value={form.status||'Hoạt động'} onChange={x=>change('status',x)}/></div>}
 {module==='reports'&&<div className="form-grid"><Field label="Mã ý kiến" value={form.opinionId} onChange={x=>change('opinionId',x)}/><Field label="Từ ngày" value={form.fromDate} type="date" onChange={x=>change('fromDate',x)}/><Field label="Đến ngày" value={form.toDate} type="date" onChange={x=>change('toDate',x)}/><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}/><Field label="Nhân viên" value={form.person} onChange={x=>change('person',x)}/><Field label="Mã phiếu / báo cáo" value={form.reportId} onChange={x=>change('reportId',x)}/><Field label="Người nhập" value={form.enteredBy} onChange={x=>change('enteredBy',x)}/><Field label="Ý kiến khắc phục của tổ trưởng" value={form.opinion} onChange={x=>change('opinion',x)} wide><textarea rows={5} value={form.opinion||''} onChange={e=>change('opinion',e.target.value)}/></Field></div>}
 {module==='feedback'&&<div className="form-grid"><Field label="Từ ngày" value={form.from} type="date" onChange={x=>change('from',x)} required/><Field label="Đến ngày" value={form.to} type="date" onChange={x=>change('to',x)} required/><Field label="Bộ phận" value={form.department} onChange={x=>change('department',x)}/><Field label="Nhân viên" value={form.person} onChange={x=>change('person',x)}/><Field label="Nội dung góp ý" value={form.text} onChange={x=>change('text',x)} wide><textarea rows={5} value={form.text||''} onChange={e=>change('text',e.target.value)}/></Field></div>}
 {module==='kpi'&&<div className="panel-card compact"><b>Lưu kết quả KPI theo đúng công thức của Script:</b><p>100 + điểm giao việc + điểm bảng kiểm − điểm vi phạm. Bảng quy đổi hiện tại được đọc từ DM_QUYDOI_KPI và các dòng sẽ được ghi vào KPI_100_DIEM.</p></div>}
 {module==='rule'&&<div className="form-grid"><Field label="STT" value={form.order} type="number" onChange={x=>change('order',x)}/><Field label="Xếp loại" value={form.ranking} onChange={x=>change('ranking',x)} required/><Field label="Từ điểm" value={form.min} type="number" onChange={x=>change('min',x)}/><Field label="Đến điểm" value={form.max} type="number" onChange={x=>change('max',x)}/><Field label="Màu" value={form.color} onChange={x=>change('color',x)}/><Field label="Trạng thái" value={form.status||'Hoạt động'} onChange={x=>change('status',x)}/></div>}
 {module==='tasks'&&<Field label="Dự phòng / phương án dự phòng" value={form.backup} onChange={x=>change('backup',x)} wide><textarea rows={3} value={form.backup||''} onChange={e=>change('backup',e.target.value)} placeholder="Phương án dự phòng cho công việc..."/></Field>}{module==='tasks'&&(form.taskId||form.id||form.row_no)&&<div className="panel-card task-saved-evidence"><h3>ẢNH MINH CHỨNG ĐÃ LƯU</h3><EvidenceLinks module="tasks" legacyId={form.taskId||form.id||`ROW${form.row_no}`} kind="image"/></div>}{['tasks','violations','reminders','plans','issues','checklists'].includes(module)&&<EvidenceUpload multiple={true} evidenceModule={module} reminderRef={form.row_no?String(form.taskId||form.reminderId||form.id||form.legacy_id||('ROW'+form.row_no)):''} refreshKey={Number(form.__evidenceRevision||0)} allowDelete={!readOnly&&!formIsSaving(form)&&normalize(form.approvalStatus)!=='da phe duyet'}/>}</fieldset>{['tasks','reminders','taskApproval'].includes(module)&&conversationId&&<ApprovalPanel key={conversationId} threadId={conversationId} kind={module==='reminders'?'reminder':'task'} dirty={Boolean(form.__dirty)} evaluation={form.evalStatus} onChanged={onApprovalChanged}/>}</div>{deleteError&&<p role="alert" className="error-box">{deleteError}</p>}{module==='reminders'&&form.__evidenceProgress&&<p className="muted" role="status" aria-live="polite">{form.__evidenceProgress}</p>}{module==='reminders'&&form.__saveNotice&&!form.__dirty&&!formIsSaving(form)&&<p role="status" style={{color:'#166534',fontWeight:700}}>{form.__saveNotice}</p>}<div className="form-actions">{inline&&canDeleteWork&&<button type="button" className="danger work-delete-btn" onClick={()=>void deleteCurrentWork()} disabled={deleteBusy||formIsSaving(form)}>{deleteBusy?'ĐANG XÓA…':module==='reminders'?'XÓA NHẮC VIỆC':'XÓA GIAO VIỆC'}</button>}<button type="button" onClick={module==='taskApproval'&&['request','view'].includes(form.approvalAction)||module==='taskApproval'&&form.approvalAction==='review'?onBackToTask:onClose} disabled={formIsSaving(form)}>{module==='taskApproval'&&['request','view','review'].includes(form.approvalAction)?'QUAY LẠI GIAO VIỆC':'HỦY'}</button>{module!=='taskApproval'&&<button type="submit" className="save-btn" disabled={formIsSaving(form)||readOnly||(['tasks','reminders'].includes(module)&&(!form.row_no&&!form.__workChoicesReady||normalize(form.approvalStatus)==='da phe duyet'))} aria-live="polite">{formIsSaving(form)&&<span className="save-spinner" aria-hidden="true"/>}{formIsSaving(form)?(module==='checklists'?'ĐANG LƯU PHIẾU GIÁM SÁT…':'ĐANG LƯU…'):form.__leaveEntry?(form.__leaveAction==='edit'?'LƯU SỬA NGHỈ PHÉP':'GHI NHẬN NGHỈ PHÉP'):['tasks','reminders','plans','violations','issues','checklists'].includes(module)?module==='checklists'?'Lưu phiếu':'LƯU DỮ LIỆU & MINH CHỨNG':'LƯU DỮ LIỆU'}</button>}</div></form></div>{inline&&<aside className="work-detail-chat" aria-label={module==='reminders'?'Trò chuyện nhắc việc':'Trò chuyện giao việc'}><h3>{module==='reminders'?'Trò chuyện nhắc việc':'Trò chuyện giao việc'}</h3>{conversationId?<iframe key={conversationId} title={module==='reminders'?'Trò chuyện nhắc việc':'Trò chuyện giao việc'} src={'/connect/index.html?inline=1&chatOnly=1&thread='+encodeURIComponent(conversationId)}/>:<div className="work-detail-chat-empty" role="status">{conversationLoading?'Đang kết nối trò chuyện…':conversationError||'Lưu tác vụ để tạo luồng trò chuyện. Sau khi lưu, mở lại công việc để nhắn tin, đính kèm ảnh và tài liệu.'}</div>}</aside>}{inline&&<button type="button" className="work-dialog-close" onClick={onClose} aria-label="Đóng cửa sổ giao việc hoặc nhắc việc" title="Đóng cửa sổ">✕<span>Đóng</span></button>}</div></div>;
}

function QuotaSettings115(){
 const [data,put]=useState<AnyRecord>({}),[team,setTeam]=useState(''),[form,setForm]=useState<AnyRecord>({}),[msg,notify]=useState(''),[busy,lock]=useState(false)
 useEffect(()=>{
  const abort=new AbortController()
  ;(async()=>{
   try{
    const day=dayVN()
    const res=await fetch('/api/modules?module=checklists&checklistMode=headers&from='+day+'&to='+day+'&department='+encodeURIComponent(team),{signal:abort.signal,cache:'no-store'})
    const d=await res.json()
    if(!res.ok||!d.canManageTemplates)throw Error(d.error||'Tài khoản chưa có quyền sửa mẫu giám sát.')
    if(!abort.signal.aborted)put(d)
   }catch(e){if(!abort.signal.aborted)notify(e instanceof Error?e.message:'Chưa tải được mẫu phiếu.')}
  })()
  return ()=>abort.abort()
 },[team])
 const forms=recordArray(data.forms).filter(f=>team&&f.department===team)
 const staff=recordArray(data.staff).filter(x=>team&&x.department===team&&x.id)
 const departments=Array.from(new Set<string>([...(data.departments||[]),...recordArray(data.forms).map(x=>x.department)].filter(Boolean)))
 async function save(){
  lock(true);notify('')
  try{
   const res=await fetch('/api/modules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:'checklistForm',op:'save',quotaOnly:true,row_no:form.row_no,code:form.code,department:team,quota:form.quota||'',cycle:form.cycle||'Tháng',since:form.since||'',until:form.until||'',quotaOwnerId:form.quotaOwnerId||''})})
   const d=await res.json()
   if(!res.ok||!d.ok||!d.form)throw Error(d.error||'Chưa lưu được chỉ tiêu.')
   setForm(d.form);put({...data,forms:recordArray(data.forms).map(x=>x.row_no===form.row_no?d.form:x)})
   notify(d.form.quota?'Đã lưu chỉ tiêu.':'Đã bỏ chỉ tiêu.')
  }catch(e){notify(e instanceof Error?e.message:'Không lưu được.')}finally{lock(false)}
 }
 return <section className="panel-card"><h3>Chỉ tiêu phiếu giám sát</h3>
 <p>Chọn tổ và mẫu đã tạo. Để trống số phiếu nếu chưa giao chỉ tiêu.</p>
 <fieldset disabled={busy} style={{border:0,minWidth:0,padding:0}}><div className="form-grid">
 <label>Bộ phận<select value={team} onChange={e=>{setTeam(e.target.value);put({...data,forms:[],staff:[]});setForm({});notify('')}}><option value="">Chọn bộ phận</option>{departments.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Phiếu giám sát<select value={form.row_no||''} onChange={e=>{setForm(forms.find(x=>String(x.row_no)===e.target.value)||{});notify('')}}><option value="">Chọn mẫu phiếu</option>{forms.map(f=><option key={f.row_no} value={f.row_no}>{f.code} · {f.name}</option>)}</select></label>
 {form.row_no&&<><label>Số phiếu<input type="number" min={1} max={999999} value={form.quota||''} onChange={e=>setForm({...form,quota:e.target.value})}/></label>
 <label>Chu kỳ<select value={form.cycle||'Tháng'} onChange={e=>setForm({...form,cycle:e.target.value})}>{['Ngày','Tuần','Tháng','Quý','Năm'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Áp dụng từ<input type="date" value={form.since||''} onChange={e=>setForm({...form,since:e.target.value})}/></label>
 <label>Đến hết ngày<input type="date" min={form.since||undefined} value={form.until||''} onChange={e=>setForm({...form,until:e.target.value})}/></label>
 <label>Người giám sát<select value={form.quotaOwnerId||''} onChange={e=>setForm({...form,quotaOwnerId:e.target.value})}><option value="">Toàn tổ</option>{staff.map(x=><option key={x.id} value={x.id}>{x.name} · {x.id}</option>)}</select></label></>}</div>
 {form.row_no&&<><p><b>{team} · {form.name} · {form.quota?form.quota+' phiếu / '+form.cycle:'Chưa thiết lập'}</b></p>
 <p>Nếu giao cho một người, chỉ tính phiếu ghi đúng tên người giám sát. Mỗi mẫu có một cấu hình hiện hành.</p>
 <button className="add-btn" type="button" onClick={save}>{busy?'Đang lưu…':'Lưu chỉ tiêu'}</button></>}
 </fieldset><p role="status">{msg}</p></section>
}

function Readable115({value}:{value:unknown}){
 const parts=String(value||'—').split(/(\*\*[^*\n]+\*\*)/g)
 return <div className="fold115-text">{parts.map((p,i)=>i%2?<strong key={i}>{p.slice(2,-2)}</strong>:p)}</div>
}
function FoldList115({rows:source,kind,render,heading}:{rows:AnyRecord[];kind:'plan'|'reminder'|'issue';render:(row:AnyRecord)=>React.ReactNode;heading:string}){
 const [opened,setOpened]=useState<string[]>([])
 const plan=kind==='plan',rem=kind==='reminder',today=dayVN()
 const [search,find]=useState('')
 const rows=rem||!search.trim()?source:source.filter(r=>normalize([r.content,r.owner,r.description,r.department,r.note,r.issue,r.result,r.cause,r.action,r.recommendation].join(' ')).includes(normalize(search.trim())))
 const keys=rows.map((r,i)=>JSON.stringify([kind,r.type,r.id||r.legacy_id||r.row_no||r.sourceId||i]))
 const all=!!keys.length&&keys.every(k=>opened.includes(k))
 return <section className="fold115">
 <style>{`
 .fold115{border:1px solid #819dbb45;border-radius:12px;overflow:hidden;background:var(--panel,#fff);min-width:0;color:#173455;container-type:inline-size}
 .fold115-top,.fold115-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 14px}
 .fold115-top strong{margin-right:auto;font-size:15px}
 .fold115-top button,.fold115-actions button{min-height:36px;cursor:pointer}
 .fold115-top button{font-size:13px;border:1px solid #8aa9cb66;color:#18589c;background:#edf5ff;border-radius:8px;padding:6px 12px}
 .fold115 .fold115-grid{display:grid!important;grid-template-columns:52px minmax(0,2.1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,.84fr);gap:12px;align-items:center;padding:12px 14px;font-size:14px;line-height:1.4;text-align:left;overflow-wrap:anywhere}
 .fold115 .fold115-head{background:#143961;color:#fff;font-size:13px;font-weight:600}
 .fold115 button.fold115-grid{width:100%;cursor:pointer;background:transparent;color:inherit;border:0;border-top:1px solid #94aec74d;border-radius:0;white-space:normal;font-weight:400;text-transform:none;height:auto}
 .fold115 button.fold115-grid:hover,.fold115 button.fold115-grid[aria-expanded=true]{background:#4389e615;box-shadow:inset 4px 0 #2674ca}
 .fold115 button:focus-visible{outline:3px solid #3086ea;outline-offset:-3px}
 .fold115-grid strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px}
 .fold115-grid small{display:block;font-size:12px;margin-top:3px;opacity:.84}
 .fold115-grid em{border-radius:7px;font-size:12px;font-weight:700;font-style:normal;display:inline-block;padding:4px 8px}
 .fold115-detail{border-top:1px solid #a0bad640;padding:16px clamp(12px,3%,32px);overflow-wrap:anywhere;background:#6494c708;font-size:14px;line-height:1.55}
 .fold115-detail h3{font-size:16px;margin:0 0 8px;color:inherit}
 .fold115-text{white-space:pre-wrap;max-width:96ch;line-height:1.65;margin:4px 0 12px;overflow-wrap:anywhere}
 .fold115-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px;margin:12px 0}
 .fold115-fields>div{min-width:0}
 .fold115-actions{border-top:1px solid #92abc34d;padding:12px 0 0;margin-top:12px}
 .fold115-actions .danger{margin-left:auto}
 .fold115-detail .evidence-row{max-width:100%;overflow-wrap:anywhere}
 [data-mode=dark] .fold115{background:#10263e;color:#e2eefb}
 @container(max-width:760px){
 .fold115 .fold115-head{display:none!important}
 .fold115 button.fold115-grid{grid-template-columns:32px minmax(0,1fr) auto;gap:6px 8px;padding:12px 9px}
 .fold115-grid>span:first-child{grid-column:1;grid-row:1}
 .fold115-grid>span:nth-child(2){grid-column:2/-1;grid-row:1}
 .fold115-grid>span:nth-child(3){grid-column:2;grid-row:2;font-size:13px}
 .fold115-grid>span:nth-child(4){grid-column:2/-1;grid-row:3;font-size:13px}
 .fold115-grid>span:nth-child(4) small{display:inline;margin-left:8px}
 .fold115-grid>span:nth-child(5){grid-column:3;grid-row:2;max-width:116px}
 .fold115-actions button{min-height:42px}
 }
 `}</style>
 <div className="fold115-top"><strong>{heading} · {rows.length}</strong>{!rem&&<input type="search" aria-label={'Tìm trong '+heading} placeholder="Tìm nội dung, phụ trách…" style={{maxWidth:'100%',width:220,minHeight:36}} value={search} onChange={e=>find(e.target.value)}/>}{!!rows.length&&<button type="button" onClick={()=>setOpened(all?[]:keys)}>{all?'Thu gọn tất cả':'Mở tất cả'}</button>}</div>
 {!rows.length?<p style={{padding:'0 14px 12px'}}>Không có nội dung phù hợp với bộ lọc.</p>:<div className="fold115-grid fold115-head"><span>STT</span><span>{plan?'Kế hoạch':rem?'Nhắc việc':'Tồn tại / Sự cố'}</span><span>{rem?'Người liên quan':'Phụ trách'}</span><span>{rem?'Ngày nhắc / Hạn':'Thời hạn'}</span><span>Trạng thái</span></div>}
 {rows.map((r,i)=>{
 const key=keys[i],expanded=opened.includes(key),date=rem?r.date||r.endDate:r.fromDate||r.date,end=plan?r.toDate:r.deadline
 const status=text(r.status),done=rem?reminderStatusGroup(status)==='done':isWorkEnded(status)||normalize(status)==='da khac phuc'
 const late=!done&&!/^hủy$/i.test(status)&&(normalize(status)==='qua han'||!!end&&/^\d{4}-\d\d-\d\d/.test(end)&&end.slice(0,10)<today)
 const title=(plan?r.content:rem?r.title:r.issue)||'Chưa có tiêu đề'
 const owner=rem?r.person||r.assignee:r.owner
 return <div key={key}><button type="button" className="fold115-grid" aria-expanded={expanded} onClick={()=>setOpened(prev=>prev.includes(key)?prev.filter(k=>k!==key):[...prev,key])}>
 <span>{expanded?'▾':'›'} {i+1}</span>
 <span><strong>{title}</strong><small>{rem?(enabledFlag(r.daily||r.remindDaily)?'↻ Hằng ngày':'Một lần'):[r.type,text(r.department).replace(/^BVNK115\s*\|\s*KSNK\s*[-–]\s*/i,'')].filter(Boolean).join(' · ')}{(r.imageName||r.documentName)?' · 📎':''}</small></span>
 <span>{owner||'Chưa phân công'}</span><span>{rem?'Nhắc '+formatDate(date):end?'Hạn '+formatDate(end):'Chưa đặt hạn'}{rem&&end?<small>Hạn {formatDate(end)}</small>:!rem&&date?<small>Từ {formatDate(date)}</small>:null}</span>
 <span><em style={late?{background:'#ffe4e6',color:'#a51b2d'}:done?{background:'#d9f6ea',color:'#106443'}:/đang/i.test(status)?{background:'#fff0c6',color:'#805000'}:{background:'#e5effb',color:'#214e83'}}>{late?'Quá hạn':status||'Chưa cập nhật'}</em></span></button>
 {expanded&&<div className="fold115-detail">{render(r)}</div>}</div>
 })}
 </section>
}
