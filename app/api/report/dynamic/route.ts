import { ksnkDepartment } from '../../../../lib/department-catalog'
import { measured } from '../../../../lib/cpu-budget'
import { actor, db } from '../../../../lib/auth'
import {
  featureScope,
  managesDepartment,
} from '../../../../lib/feature-permissions'
import { hydrate, validate, directory } from '../../../../lib/dynamic'
import { privateSheet } from '../../../../lib/google-sheet'
import { sourceMetrics } from '../../../../lib/source-metrics'
import { dailyCounts, countPeriods } from '../../../../lib/daily-counts'
import { previousPeriod } from '../../../../lib/team-script'
const reply = (v: unknown, status = 200) =>
  Response.json(v, { status, headers: { 'Cache-Control': 'private,no-store' } })
const deny = () =>
  reply({ error: 'Không có quyền hoặc bộ phận đã ngừng hoạt động.' }, 403)
const versions = () => db().from('nk_report_versions')
async function handle(req: Request) {
  const u = await actor(),
    q = new URL(req.url).searchParams,
    editing = q.has('edit')
  if (!u || (editing && !u.admin)) return deny()
  const scope = u.admin ? 'hospital' : await featureScope(u, 'reports', 'view')
  if (scope !== 'team' && scope !== 'hospital') return deny()
  const depts = []
  for (let i = 0; ; i += 500) {
    const { data, error } = await db()
      .from('nk_legacy_rows')
      .select('legacy_id,data')
      .eq('sheet_name', 'DM_BOPHAN')
      .order('row_no')
      .range(i, i + 499)
    if (error) throw Error()
    depts.push(
      ...directory(data).filter(
        (d) => ksnkDepartment(d.name) && (scope === 'hospital' || managesDepartment(u, d.name)),
      ),
    )
    if (data.length < 500) break
  }
  if (!q.has('dept') && req.method === 'GET')
    return reply({ depts, admin: u.admin })
  const d = depts.find((d) => d.id === q.get('dept'))
  if (!d) return deny()
  const reqRev = Number(q.get('rev'))
  let query = versions()
    .select('config,rev')
    .eq('dept', d.id)
    .order('rev', { ascending: false })
    .limit(1)
  if (editing && reqRev && req.method === 'GET') query = query.eq('rev', reqRev)
  const { data, error } = await query.maybeSingle()
  if (error) throw Error()
  const rev = data?.rev || 0,
    config = hydrate(data?.config || { templates: [], sources: [] })
  if (req.method === 'POST') {
    if (
      !u.admin ||
      !editing ||
      req.headers.get('origin') !== new URL(req.url).origin
    )
      return deny()
    const b = await req.json()
    if (b.rev !== rev)
      return reply({ error: 'Đã có phiên bản mới hơn. Hãy tải lại.' }, 409)
    try {
      validate(b.config)
    } catch (e) {
      return reply({ error: String(e) }, 400)
    }
    const result = await versions().insert({
      dept: d.id,
      author: u.id,
      rev: rev + 1,
      config: b.config,
    })
    return result.error
      ? reply({ error: 'Không lưu được. Kiểm tra phiên bản.' }, 409)
      : reply({ rev: rev + 1 })
  }
  if (editing) return reply({ rev, config })
  if (q.has('metric')) {
    const trial = u.admin && q.get('trial') === '1'
    const t = config.templates.find(
        (x) => (trial || x.enabled) && x.id === q.get('metric'),
      ),
      s = config.sources.find((x) => x.id === t?.source)
    if (!s || !t || s.kind !== 'sheet' || t.script || reqRev !== rev)
      return deny()
    const from = q.get('from') || '',
      to = q.get('to') || ''
    if (
      ![from, to].every(
        (a) => /^\d{4}-\d\d-\d\d$/.test(a) && Number.isFinite(Date.parse(a)),
      ) ||
      to < from
    )
      return deny()
    if (t.metric === 'count') {
      const key = {
        dept: d.id,
        source_id: s.id,
        sheet_id: s.sheet.split('/')[5],
        tab: s.tab,
        date_column: s.date.trim().toLowerCase(),
      }
      const cache = () => db().from('nk_daily_sheet_counts')
      const { data: saved } = await cache()
        .select('counts,captured_at')
        .match(key)
        .maybeSingle()
      const cached = () => {
        const stamp = new Date(saved!.captured_at)
        const cutoff = new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(stamp)
        if (from > cutoff)
          return reply(
            {
              error:
                'Bản lưu chỉ đến ' +
                cutoff +
                '. Dùng Đọc tại máy để bổ sung số liệu mới.',
            },
            422,
          )
        const stampText = stamp.toLocaleString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
        })
        return reply({
          ...countPeriods(saved!.counts, from, to),
          note:
            'Bản tổng hợp Google Sheets lúc ' +
            stampText +
            ' (giờ Việt Nam).' +
            (to > cutoff ? ' Kỳ này chỉ có số liệu đến ' + cutoff + '.' : ''),
        })
      }
      if (!trial && saved && Date.now() - Date.parse(saved.captured_at) < 60000)
        return cached()
      let tab
      try {
        tab = await privateSheet(s.sheet, s.tab)
      } catch {
        tab = null
      }
      if (!tab) {
        if (!trial && saved) return cached()
        return reply(
          {
            error:
              'Chưa kết nối được Google Sheets. Mở Đọc tại máy để dán cột ngày.',
          },
          422,
        )
      }
      if (tab.name !== s.tab)
        return reply(
          {
            error:
              'GID của đường dẫn khác tên tab đã chọn. Kiểm tra lại nguồn.',
          },
          422,
        )
      let counts
      try {
        counts = dailyCounts(tab.rows, s.date)
      } catch {
        return reply(
          { error: 'Kiểm tra tiêu đề cột ngày và định dạng ngày.' },
          422,
        )
      }
      if (!trial && Object.keys(counts).length)
        await cache().upsert({
          ...key,
          counts,
          captured_at: new Date().toISOString(),
        })
      return reply({
        ...countPeriods(counts, from, to),
        note: 'Đọc trực tiếp từ Google Sheets.',
      })
    }
    try {
      const tab = await privateSheet(s.sheet, s.tab)
      if (!tab || tab.name !== s.tab)
        return reply(
          {
            error:
              'Kiểm tra kết nối Google Sheets, mã GID và tên tab. Dùng nguồn thủ công hoặc Apps Script giới hạn truy cập.',
          },
          422,
        )
      const def = {
        name: s.name,
        spreadsheet: s.sheet,
        sheet: s.tab,
        dateColumn: s.date,
        metrics: [{ ...t, label: t.name, method: t.metric as 'count' }],
      }
      const read = (a: string, b: string) =>
        sourceMetrics(def, tab.rows, a, b)[0].value
      const p = previousPeriod(from, to)
      return reply({ x: read(from, to), prior: read(p.from, p.to) })
    } catch {
      return reply(
        {
          error:
            'Không đọc được Google Sheet. Kiểm tra quyền đọc, tab, cột ngày và định dạng các ô.',
        },
        422,
      )
    }
  }
  const list = config.templates
    .filter((t) => t.enabled)
    .map((t) => {
      const s = config.sources.find((s) => s.id === t.source)
      if (!s) throw Error()
      const origin =
        s.kind === 'sheet'
          ? config.sources.find(
              (a) =>
                a.kind === 'sheet' &&
                a.sheet.split('/')[5] === s.sheet.split('/')[5] &&
                a.tab === s.tab,
            )?.id
          : s.id
      return {
        ...t,
        origin,
        date: s.date,
        code: undefined,
        html: undefined,
        kind: t.script ? 'web' : s.kind,
        url: t.url || s.url,
        sourceName: s.name,
      }
    })
  return reply({ rev, list, draft: config.templates.length - list.length })
}
const run = (r: Request) =>
  handle(r).catch(() =>
    reply(
      { error: 'Không đọc được cấu hình. Kiểm tra kết nối và phiên bản.' },
      503,
    ),
  )
export async function GET(req: Request) {
  return measured(() => run(req))
}
export async function POST(req: Request) {
  return measured(() => run(req))
}
