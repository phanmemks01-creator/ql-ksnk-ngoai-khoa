import { measured } from '../../../../lib/cpu-budget'
import { NextResponse } from 'next/server'
import { actor } from '../../../../lib/auth'
import { supabaseAdmin } from '../../../../lib/supabase'
import { loadCssdReport } from '../../../../lib/cssd-report'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

import { directory, hydrate } from '../../../../lib/dynamic'
import {
  featureScope,
  managesDepartment,
} from '../../../../lib/feature-permissions'
function text(value: unknown) {
  return value == null ? '' : String(value).trim()
}
function db() {
  const client = supabaseAdmin()
  if (!client) throw new Error('SUPABASE_SERVICE_ROLE_KEY chưa cấu hình')
  return client
}

export async function GET(req: Request) {
  return measured(() => cpuGET(req))
}
async function cpuGET(req: Request) {
  const user = await actor()
  if (!user)
    return NextResponse.json(
      { ok: false, error: 'Chưa đăng nhập' },
      { status: 401 },
    )
  try {
    const url = new URL(req.url)
    const from = text(url.searchParams.get('from'))
    const to = text(url.searchParams.get('to'))
    const client = db()
    const original = await client
      .from('nk_report_versions')
      .select('dept')
      .eq('rev', 1)
      .contains('config', { templates: [{ id: 'initial', legacy: 'cssd' }] })
      .maybeSingle()
    if (original.error) throw original.error
    const dept = original.data?.dept
    const denied = () =>
      NextResponse.json(
        { ok: false, error: 'Không có quyền xem báo cáo tổ.' },
        { status: 403 },
      )
    if (!dept) return denied()
    const catalog = await client
      .from('nk_legacy_rows')
      .select('legacy_id,data')
      .eq('sheet_name', 'DM_BOPHAN')
      .eq('legacy_id', dept)
    if (catalog.error) throw catalog.error
    const d = directory(catalog.data || []).find((v) => v.id === dept)
    const scope = user.admin
      ? 'hospital'
      : await featureScope(user, 'reports', 'view')
    if (
      !d ||
      !(
        scope === 'hospital' ||
        (scope === 'team' && managesDepartment(user, d.name))
      )
    )
      return denied()
    const { data, error } = await client
      .from('nk_report_versions')
      .select('config')
      .eq('dept', dept)
      .order('rev', { ascending: false })
      .limit(1)
      .single()
    if (error || !data) throw Error()
    const cfg = hydrate(data.config)
    const t = cfg.templates.find(
      (t) => t.id === 'volume' && t.enabled && !t.script,
    )
    const source = cfg.sources.find(
      (s) => s.id === t?.source && s.kind === 'sheet',
    )
    if (
      !t ||
      !source ||
      t.metric !== 'count' ||
      t.cycle !== 'day' ||
      t.quality ||
      t.formula !== 'x' ||
      !/[?#&]gid=\d+/.test(source.sheet)
    )
      return NextResponse.json(
        { ok: false, error: 'Mở Báo cáo tổ để xem mẫu động hiện tại.' },
        { status: 409 },
      )
    const result = await loadCssdReport(
      {
        cssdReportUrl: source.sheet,
        cssdSourceSheet: source.tab,
        cssdTargetPerDay: t.target,
      },
      from,
      to,
    )
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    console.error('[cssd-report:get]', error)
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        error:
          error instanceof Error
            ? error.message
            : 'Không đọc được nguồn dữ liệu DỤNG CỤ',
      },
      { status: 503 },
    )
  }
}
