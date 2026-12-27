import { measured } from '../../../../lib/cpu-budget'
import { actor, db } from '../../../../lib/auth'
import {
  featureScope,
  managesDepartment,
} from '../../../../lib/feature-permissions'
import {
  programSource,
  directScript,
  hydrate,
  validate,
  directory,
} from '../../../../lib/dynamic'
import { privateSheet, programSheet } from '../../../../lib/google-sheet'
import { sourceMetrics } from '../../../../lib/source-metrics'
import { dailyCounts, countPeriods } from '../../../../lib/daily-counts'
import { validReportDates, previousPeriod } from '../../../../lib/team-script'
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
        (d) =>
          scope === 'hospital' || managesDepartment(u, d.name),
      ),
    )
    if (data.length < 500) break
  }
  // Only expose enabled departments already in this user's report scope.
  if (q.has('configured') && !q.has('dept') && req.method==='GET'){
    const configured=[]
    let staffTemplate=false
    for(const team of depts){
      const {data:latest,error}=await versions().select('config').eq('dept',team.id).order('rev',{ascending:false}).limit(1).maybeSingle()
      if(error)throw error
      if(!latest?.config)continue
      const cfg=hydrate(latest.config)
      if(/Tổ Giám sát$/iu.test(team.name.trim())&&cfg.templates.some(t=>t.enabled&&t.script&&t.code?.includes('function buildReport(data)')&&t.html?.includes('Hiệu suất giám sát nhân viên')))staffTemplate=true
      if(cfg.templates.some(t=>t.enabled&&cfg.sources.some(s=>s.id===t.source)))configured.push(team)
    }
    return reply({depts:configured,monitorDept:staffTemplate?'':depts.find(d=>/Tổ Giám sát$/iu.test(d.name.trim()))?.name||''})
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
  if (q.has('preview')) {
    if (!u.admin || !editing || req.method !== 'POST' || req.headers.get('origin') !== new URL(req.url).origin) return deny()
    try {
      const { sheet, code, html, ppt, templateId, from='', to='' } = await req.json()
      if(typeof from!=='string'||typeof to!=='string'||((from||to)&&!validReportDates(from,to)))throw Error('Kiểm tra ngày bắt đầu và kết thúc của kỳ chạy thử.')
      const existing=typeof templateId==='string'?config.templates.find(t=>t.id===templateId):undefined
      const previewTeam=existing?.legacy||d.id
      if (typeof sheet !== 'string' || !/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]{20,}/.test(sheet) || typeof code !== 'string' || !code.trim() || code.length > 250000 || typeof html !== 'string' || !html.trim() || html.length > 250000) throw Error('Kiểm tra đường dẫn và hai tập lệnh.')
      const name = code.match(/\bTEN_TAB\s*=\s*(['"])(.*?)\1/)?.[2] || ''
      const tab = await programSheet(sheet, code, name)
      if (!tab) throw Error('Không đọc được Google Sheets. Kiểm tra quyền đọc và GID.')
      if(name&&tab.name!==name)throw Error('Tên tab trong Code.gs không khớp nguồn Google Sheets.')
      const { runSheetProgram } = await import('../../../../lib/sheet-program')
      const packet = await runSheetProgram(code, tab, previewTeam, from, to)
      if (ppt && !packet.blocks?.length) throw Error('Thiếu bảng dữ liệu PowerPoint.')
      return reply({ packet, html, tab: tab.name, rows: tab.rows.length })
    } catch (e) { return reply({error: e instanceof Error ? e.message : 'Chạy thử thất bại.'},422) }
  }
  if (q.has('program')) {
    const t = config.templates.find(
      (x) =>
        x.id === q.get('program') &&
        (x.enabled || (u.admin && q.get('trial') === '1')),
    )
    const base = config.sources.find((x) => x.id === t?.source)
    const s = t && base ? programSource(t, base) : undefined
    if (!s || !t || !directScript(t, s) || reqRev !== rev) return deny()
    const from = q.get('from') || '',
      to = q.get('to') || ''
    if ((from || to) && !validReportDates(from, to))
      return reply({ error: 'Kiểm tra ngày bắt đầu và kết thúc.' }, 400)
    try {
      let tab
      if (req.method === 'POST') {
        if (req.headers.get('origin') !== new URL(req.url).origin) return deny()
        const { text } = await req.json()
        if (typeof text !== 'string' || !text.trim() || text.length > 2000000)
          return reply(
            { error: 'Kiểm tra dữ liệu dán, tối đa 2 triệu ký tự.' },
            400,
          )
        tab = {
          id: s.sheet.split('/')[5],
          gid: s.sheet.match(/[#?&]gid=(\d+)/)?.[1] || '',
          name: s.tab || t.code.match(/TEN_TAB\s*=\s*['"]([^'"]+)/)?.[1] || '',
          rows: text
            .trimEnd()
            .split(/\r?\n/)
            .map((line) => line.split('\t')),
        }
      } else {
        const scriptTab = t.code.match(/\bTEN_TAB\s*=\s*(['"])(.*?)\1/)?.[2] || s.tab
        tab = await programSheet(s.sheet, t.code, scriptTab)
        if (!tab)
          throw Error(
            'Chưa kết nối Google Sheets riêng tư. Kiểm tra tài khoản đọc Sheets hoặc dùng đường dẫn Apps Script trong Cài đặt.',
          )
        if (scriptTab && tab.name !== scriptTab)
          throw Error('Tên tab trong Code.gs không khớp đường dẫn Google Sheets.')
      }
      const { runSheetProgram } = await import('../../../../lib/sheet-program')
      const packet = await runSheetProgram(
        t.code,
        tab,
        t.legacy || d.id,
        from,
        to,
      )
      if ('data' in packet && !t.html.trim())
        throw Error('Cần Index.html để hiển thị dữ liệu tùy chọn.')
      return reply({ packet, html: t.html })
    } catch (e) {
      return reply(
        { error: e instanceof Error ? e.message : 'Không chạy được mẫu.' },
        422,
      )
    }
  }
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
        direct: directScript(t, s),
        scriptSheet: undefined,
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
