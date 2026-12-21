import { NextResponse } from 'next/server'
import { hasSession } from '../../../../lib/auth'
import { supabaseAdmin } from '../../../../lib/supabase'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SHEET = 'CAI_DAT_HE_THONG'
const DEFAULT_UNIT_NAME = 'BỆNH VIỆN NGOẠI KHOA 115 NGHỆ AN'
const DEFAULT_SOFTWARE_NAME = 'HỆ THỐNG QUẢN LÝ KSNK'
type AnyRecord = Record<string, any>

function db() {
  const client = supabaseAdmin()
  if (!client) throw new Error('SUPABASE_SERVICE_ROLE_KEY chưa cấu hình')
  return client
}
function text(value: unknown) {
  return value == null ? '' : String(value).trim()
}
function clean(value: unknown, label: string, fallback: string) {
  const result = text(value).replace(/\s+/g, ' ')
  if (!result) return fallback
  if (result.length > 160)
    throw new Error(`${label} không được vượt quá 160 ký tự.`)
  return result
}
async function readSettings() {
  const { data, error } = await db()
    .from('nk_legacy_rows')
    .select('row_no,legacy_id,data')
    .eq('sheet_name', SHEET)
    .eq('row_no', 1)
    .maybeSingle()
  if (error) throw error
  return data as {
    row_no: number
    legacy_id?: string | null
    data: AnyRecord
  } | null
}

export async function GET(req:Request) {
  if (!(await hasSession()))
    return NextResponse.json(
      { ok: false, error: 'Chưa đăng nhập' },
      { status: 401 },
    )
  try {
    const row = await readSettings()
    const data = row?.data || {}
    const path=String(data['Logo path']||data['Logo tệp']||'').trim()
    let logoUrl=''
    if(path && new URL(req.url).searchParams.get('logo')==='1'){
      try{
        const signed=await db().storage.from(process.env.SUPABASE_STORAGE_BUCKET||'documents').createSignedUrl(path,600)
        logoUrl=signed.data?.signedUrl||''
      }catch{ /* Optional brand image */ }
    }
    return NextResponse.json(
      {
        ok: true,
        logoUrl,
        unitName: clean(
          data['Tên đơn vị'],
          'Tên đơn vị',
          DEFAULT_UNIT_NAME,
        ).replace(
          /^BỆNH VIỆN (?:ĐA KHOA )?115(?: NGHỆ AN)?$/iu,
          DEFAULT_UNIT_NAME,
        ),
        softwareName: clean(
          data['Tên hệ thống phần mềm'],
          'Tên hệ thống phần mềm',
          DEFAULT_SOFTWARE_NAME,
        ),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (error) {
    console.error('[general-settings:get]', error)
    return NextResponse.json(
      { ok: false, error: 'Không đọc được tên hiển thị hệ thống' },
      { status: 503 },
    )
  }
}

export async function POST(req: Request) {
  if (req.headers.get('origin') !== new URL(req.url).origin)
    return NextResponse.json(
      { ok: false, error: 'Yêu cầu không hợp lệ' },
      { status: 403 },
    )
  if (!(await hasSession()))
    return NextResponse.json(
      { ok: false, error: 'Chưa đăng nhập' },
      { status: 401 },
    )
  try {
    const body = (await req.json()) as AnyRecord
    const unitName = clean(body.unitName, 'Tên đơn vị', DEFAULT_UNIT_NAME)
    const softwareName = clean(
      body.softwareName,
      'Tên hệ thống phần mềm',
      DEFAULT_SOFTWARE_NAME,
    )
    if (
      'cssdReportUrl' in body ||
      'cssdSourceSheet' in body ||
      'cssdTargetPerDay' in body
    )
      return NextResponse.json(
        {
          ok: false,
          error: 'Hãy tải lại trang và sửa nguồn trong Đường link báo cáo.',
        },
        { status: 409 },
      )
    const old = await readSettings()
    const data = {
      ...(old?.data || {}),
      'Tên đơn vị': unitName,
      'Tên hệ thống phần mềm': softwareName,
      'Cập nhật lúc': new Date().toISOString(),
    }
    const { error } = await db()
      .from('nk_legacy_rows')
      .upsert(
        {
          sheet_name: SHEET,
          row_no: 1,
          legacy_id: old?.legacy_id || 'CAI_DAT_HE_THONG',
          data,
        },
        { onConflict: 'sheet_name,row_no' },
      )
    if (error) throw error
    return NextResponse.json({
      ok: true,
      unitName,
      softwareName,
      message: 'Đã lưu tên hiển thị.',
    })
  } catch (error) {
    console.error('[general-settings:post]', error)
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'Không lưu được cài đặt hiển thị',
      },
      { status: 503 },
    )
  }
}
