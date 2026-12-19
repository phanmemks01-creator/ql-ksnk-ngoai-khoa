import type { SupabaseClient } from '@supabase/supabase-js';

// Chỉ ghi mã lỗi chuẩn. Tuyệt đối không ghi phản hồi, thông tin tài khoản hoặc khóa.
export function failureCode(error: unknown, status?: number) {
 const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
 if (/^(?:[0-9A-Z]{5}|PGRST[0-9]{3}|ETIMEDOUT|ECONNRESET|ENOTFOUND)$/.test(code)) return code;
 if (status && status >= 400 && status <= 599) return 'HTTP_' + status;
 return 'REQUEST_FAILED';
}
export const loginTables = {
 cx_people:'id,username,unit,active,admin,credential,version,name,staff_code,department,work_view,work_edit,team_department,team_lead,work_role_reviewed,legacy_operator,managed_departments,position_policy,can_approve_work,pending_login',
 cx_sessions:'token,person,version,expires',
 cx_attempts:'bucket,hits,expires'
};
export const workTables = {
 nk_legacy_rows:'id,sheet_name,row_no,legacy_id,data',
 cx_threads:'id,kind,source_row,owner_id,performers,observers,units',
 cx_messages:'thread,sender,seq',
 nk_feature_permissions:'person,grants',
 nk_role_permission_defaults:'role,grants',
 nk_report_permissions:'person,scope,can_export'
};
export async function checkTable(client: SupabaseClient, table: string, columns: string) {
 try {
  // GET không lấy bản ghi. Phản hồi lỗi HEAD có thể trống ngay cả khi thiếu bảng.
  const res = await client.from(table).select(columns).limit(0).abortSignal(AbortSignal.timeout(8000));
  return !res.error && res.status === 200 && Array.isArray(res.data) ? 'OK' : failureCode(res.error,res.status);
 } catch (e) { return failureCode(e); }
}
