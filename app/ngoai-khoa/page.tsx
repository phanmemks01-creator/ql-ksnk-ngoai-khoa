import MeetingReminder from '../MeetingReminder'
import AccountLink from '../AccountLink'
import Resources from '../Resources'
import {reportAccess} from '../../lib/report-access';
import Live from '../Live';
import Dock from '../LegacyConnectDock';
import {redirect} from 'next/navigation';
import {actor} from '../../lib/auth';
import LegacyDashboard from '../LegacyDashboard';
import Quick from '../HeaderQuickActions';
import Detail from '../ReminderDetailActions';
import {WorkProvider} from '../WorkBoard';
export default async function Dashboard({searchParams}:{searchParams:Promise<{work?:string;thread?:string;employee?:string}>}){
 const params=await searchParams,user=await actor();
 if(!user)redirect('/');
 const manager=user.admin||(user.legacy_operator&&user.work_view&&user.work_edit);

 const chat=params.work==='chat';
 const chatQuery=chat&&params.thread?'&thread='+encodeURIComponent(params.thread):'';
 const utility=['account','chat',...(user.admin?['admin','permissions']:[])].includes(params.work||'')&&(chat||!params.thread);
 const auxiliary=utility||['meeting','document'].includes(params.work||'')
 const grant=auxiliary?{scope:'none'}:await reportAccess(user)
 return <WorkProvider key={user.id} auxiliary={auxiliary} who={user.id} legacy={manager} team={user.team_lead||(user.legacy_operator&&!manager)}>{utility&&<nav aria-label="Tài khoản bệnh viện" className="nk-account-nav">{utility&&<a href="/ngoai-khoa">Trang chủ</a>}<a href="/ngoai-khoa?work=chat" aria-current={chat?'page':undefined}>CONNECT · Trao đổi</a><a href="/ngoai-khoa?work=account">{user.name} · Tài khoản</a>{user.admin&&<><a href="/ngoai-khoa?work=admin">Quản trị nhân viên</a><a href="/ngoai-khoa?work=permissions">Ma trận cấp quyền</a></>}</nav>}
 {params.work==='account'&&<AccountLink/>}{params.work==='meeting'||params.work==='document'?<Resources meeting={params.work==='meeting'} who={user.id}/>:utility?(params.work==='permissions'?<iframe className="nk-workboard nk-permissions-frame" title="Ma trận cấp quyền" src="/ngoai-khoa/permissions"/>:<iframe className="nk-workboard" title="Tài khoản và trao đổi riêng" src={'/connect/index.html?utility=1'+(user.admin&&params.work==='admin'&&params.employee?'&employee='+encodeURIComponent(params.employee):'')+chatQuery+'#'+params.work}/>):<><Quick/>{manager&&<><Detail/></>}<LegacyDashboard admin={user.admin} matrixAccess={grant.scope!=='none'} initialReminder={params.work==='reminder'} manager={manager} who={user.id} openWork={Boolean(params.work)} creatorName={user.admin&&!user.staff_code?user.username:user.name}/></>}
 <Dock who={user.id}/><Live who={user.id}/><MeetingReminder who={user.id}/></WorkProvider>;
}
