'use client'
import { useEffect, useState, useRef } from 'react'
import {
  performance,
  calculate,
  type Config,
  type Source,
  type Template,
} from '../lib/dynamic'
import {
  chartFields,
  previousPeriod,
  validatePacket,
  type Packet,
  type Block,
} from '../lib/team-script'
import { activeDepartment } from '../lib/department-catalog'
import { sourceMetrics } from '../lib/source-metrics'
import './dynamic.css'
import { ScriptEditor } from './TeamScripts'
type Dept = { id: string; name: string }
type Row = Record<string, any>
async function request(args: Record<string, string> = {}, body?: unknown) {
  const res = await fetch('/api/report/dynamic?' + new URLSearchParams(args), {
    cache: 'no-store',
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  })
  const d = await res.json()
  if (!res.ok) throw Error(d.error || 'Kiểm tra quyền truy cập.')
  return d
}
async function settingsDirectory(): Promise<{ depts: Dept[] }> {
  const res = await fetch('/api/settings/departments', { cache: 'no-store' })
  const data = await res.json()
  if (!res.ok || !data.ok)
    throw Error(data.error || 'Không tải được Tên bộ phận.')
  const active = new Set<string>(data.departments)
  return {
    depts: data.catalog
      .filter((r: Row) => active.has(r.name) && activeDepartment(r.status))
      .map((r: Row) => ({ id: r.legacy_id, name: r.name })),
  }
}
function useDirectory(settings = false) {
  const [teams, set] = useState<Dept[]>([]),
    [error, fail] = useState('')
  useEffect(() => {
    let live = true
    let sequence = 0
    function refresh() {
      const ticket = ++sequence
      void (settings ? settingsDirectory() : request())
        .then((r) => {
          if (live && ticket === sequence) {
            set(r.depts)
            fail('')
          }
        })
        .catch((e) => {
          if (live && ticket === sequence) fail(String(e))
        })
    }
    refresh()
    if (settings) window.addEventListener('focus', refresh)
    return () => {
      live = false
      window.removeEventListener('focus', refresh)
    }
  }, [settings])
  return { teams, error }
}
export function DynamicSettings({
  initialDept = '',
}: { initialDept?: string } = {}) {
  const started = useRef(false)
  const { teams, error } = useDirectory(true)
  const [id, pick] = useState(''),
    [config, set] = useState<Config>({ templates: [], sources: [] }),
    [rev, version] = useState(-1),
    [msg, say] = useState(''),
    [busy, lock] = useState(false),
    [dirty, mark] = useState(false)
  async function load(dept: string) {
    if (!dept || busy || (dirty && !confirm('Bỏ thay đổi chưa lưu?'))) return
    lock(true)
    try {
      const d = await request({ dept, edit: '1' })
      pick(dept)
      set(d.config)
      version(d.rev)
      mark(false)
      say('')
    } catch (e) {
      say(String(e))
    } finally {
      lock(false)
    }
  }
  useEffect(() => {
    if (!initialDept || started.current || !teams.length) return
    started.current = true
    if (teams.some((d) => d.id === initialDept)) void load(initialDept)
    else say('Bộ phận không còn trong danh mục hoạt động.')
  }, [initialDept, teams])
  async function save(next: Config) {
    lock(true)
    try {
      const r = await request({ dept: id, edit: '1' }, { rev, config: next })
      set(next)
      version(r.rev)
      mark(false)
      say('Đã lưu và áp dụng. Mở lại báo cáo để tải mẫu mới.')
    } finally {
      lock(false)
    }
  }
  return (
    <section className="dyn panel-card simple-settings">
      <h2>Đường link báo cáo theo bộ phận</h2>
      <select
        aria-label="Bộ phận"
        disabled={busy}
        value={id}
        onChange={(e) => load(e.target.value)}
      >
        <option value="" disabled>
          Chọn bộ phận
        </option>
        {teams.map((d) => (
          <option
            key={d.id || d.name}
            value={d.id || 'unregistered-' + d.name}
            disabled={!d.id}
          >
            {d.name}
            {!d.id ? ' · Chưa cấp mã' : ''}
          </option>
        ))}
      </select>
      {id && teams.some((d) => d.id === id) && (
        <ScriptEditor
          key={id + '-' + rev}
          config={config}
          save={save}
          busy={busy}
          mark={() => {
            mark(true)
            say('')
          }}
        />
      )}
      {(error || msg) && <p role="status">{error || msg}</p>}
    </section>
  )
}
type Item = Template & {
  direct?: boolean
  kind: Source['kind']
  sourceName: string
  date: string
  origin: string
}
type Loaded = {
  period?: [string, string]
  html?: string
  customData?: unknown
  blocks: Block[]
  selected: boolean
  signature: string
}
export function DynamicPanel({
  data,
  query,
  change,
}: {
  data: Row
  query: string
  change: (packet?: Packet) => void
}) {
  const { teams, error } = useDirectory()
  const { department, from, to } = data.filters
  const [opened, set] = useState<string[]>([])
  const [records, keep] = useState<Record<string, Loaded>>({})
  const latest = useRef(records)
  function update(id: string, item: Loaded) {
    const next = { ...latest.current, [id]: item },
      used = new Set<string>(),
      blocks: Block[] = []
    for (const v of Object.values(next))
      if (v.selected) {
        if (used.has(v.signature))
          throw Error(
            'Chỉ số này đã được chọn từ cùng nguồn. Bỏ chọn mẫu cũ trước.',
          )
        used.add(v.signature)
        blocks.push(...v.blocks)
      }
    latest.current = next
    keep(next)
    change(
      blocks.length
        ? {
            team: teams.find((d) => d.name === department)?.id || 'all',
            from,
            to,
            label: department || 'Toàn khoa',
            blocks,
          }
        : undefined,
    )
  }
  const list = teams.filter((d) => !department || d.name === department)
  return (
    <section className="dyn panel-card">
      <h3>
        Hiệu suất và báo cáo riêng ·{' '}
        {Object.values(records).filter((r) => r.selected).length} mẫu đã chọn
      </h3>
      {error || (!list.length ? 'Chưa có bộ phận phù hợp.' : '')}
      {list.map((d) => (
        <div key={d.id}>
          {!department && (
            <button
              onClick={() =>
                set(
                  opened.includes(d.id)
                    ? opened.filter((k) => k !== d.id)
                    : [...opened, d.id],
                )
              }
            >
              {opened.includes(d.id) ? 'Thu gọn' : 'Mở'} · {d.name}
            </button>
          )}
          {(department || opened.includes(d.id)) && (
            <Group {...{ d, from, to, data, query, records, update }} />
          )}
        </div>
      ))}
    </section>
  )
}
function Group({
  d,
  from,
  to,
  data,
  query,
  records,
  update,
}: {
  d: Dept
  from: string
  to: string
  data: Row
  query: string
  records: Record<string, Loaded>
  update: (id: string, v: Loaded) => void
}) {
  const [cfg, set] = useState<{ list: Item[]; rev: number; draft: number }>(),
    [msg, say] = useState('Đang kiểm tra danh mục…')
  useEffect(() => {
    let live = true
    request({ dept: d.id })
      .then((r) => {
        if (live) set(r)
      })
      .catch((e) => {
        if (live) say(String(e))
      })
    return () => {
      live = false
    }
  }, [d.id])
  if (!cfg) return <p>{msg}</p>
  return (
    <>
      {!cfg.list.length && (
        <p>Chưa có báo cáo. Mở Đường link báo cáo theo bộ phận để cài đặt.</p>
      )}
      {cfg.list.map((t) => {
        const id = d.id + '/' + cfg.rev + '/' + t.id
        return (
          <ItemView
            key={id}
            {...{ d, from, to, data, query, t }}
            rev={cfg.rev}
            record={records[id]}
            update={(r) => update(id, r)}
          />
        )
      })}
    </>
  )
}
function ItemView({
  t,
  d,
  from: reportFrom,
  to: reportTo,
  data,
  query,
  rev,
  record,
  update,
}: {
  t: Item
  d: Dept
  from: string
  to: string
  data: Row
  query: string
  rev: number
  record?: Loaded
  update: (r: Loaded) => void
}) {
  const [dirty, invalidate] = useState(false),
    [raw, input] = useState(''),
    [x, setX] = useState(''),
    [y, setY] = useState(''),
    [prev, setPrev] = useState(''),
    [py, setPy] = useState(''),
    [msg, say] = useState(''),
    [busy, lock] = useState(false)
  const [dates, setDates] = useState<[string, string]>(
    record?.period || [reportFrom, reportTo],
  )
  const [embedded, embed] = useState('')
  const custom = t.kind === 'web'
  const [from, to] = custom ? dates : [reportFrom, reportTo]
  const team = t.legacy || d.id
  const url = t.url + '?' + new URLSearchParams({ team, from, to })
  const period =
    from && to && from <= to ? previousPeriod(from, to) : { from: '', to: '' }
  function toggle(selected: boolean) {
    try {
      if (record) update({ ...record, selected })
      say('')
    } catch (e) {
      say(String(e))
    }
  }
  function clearResult() {
    if (record?.selected) toggle(false)
    invalidate(true)
    say('')
  }
  async function read() {
    clearResult()
    lock(true)
    invalidate(true)
    say('Đang kiểm tra…')
    try {
      if (!period.from) throw Error('Chọn ngày bắt đầu và kết thúc.')
      let note = ''
      let blocks: Block[]
      let html = ''
      let customData: unknown
      if (t.direct) {
        const result = await request(
          {
            dept: d.id,
            program: t.id,
            rev: String(rev),
            from,
            to,
          },
          raw.trim() ? { text: raw } : undefined,
        )
        if (Object.hasOwn(result.packet, 'data')) {
          customData = result.packet.data
          blocks = result.packet.blocks.length
            ? validatePacket(result.packet, team, from, to).blocks
            : []
        } else blocks = validatePacket(result.packet, team, from, to).blocks
        html = result.html || ''
      } else if (t.kind === 'web') {
        let text = raw.trim()
        if (!text) {
          if (!t.url) throw Error('Thiếu URL /exec.')
          const res = await fetch(url + '&format=json', {
            credentials: 'omit',
            cache: 'no-store',
            signal: AbortSignal.timeout(12000),
          })
          if (!res.ok || !res.headers.get('content-type')?.includes('json'))
            throw Error('Mở Web App, sao chép JSON rồi dán vào ô nhập.')
          text = await res.text()
        }
        if (text.length > 500000) throw Error('Kết quả quá lớn.')
        blocks = validatePacket(JSON.parse(text), team, from, to).blocks
      } else {
        let a: number | null = x.trim() ? Number(x) : null,
          b: number | null = prev.trim() ? Number(prev) : null
        if (t.kind === 'sheet' && raw.trim()) {
          const rows = raw
            .trim()
            .split(/\r?\n/)
            .map((line) => line.split('\t'))
          const cfg = {
            name: t.name,
            spreadsheet: '',
            sheet: '',
            dateColumn: t.date,
            metrics: [{ ...t, label: t.name, method: t.metric as 'count' }],
          }
          a = sourceMetrics(cfg, rows, from, to)[0].value
          b = sourceMetrics(cfg, rows, period.from, period.to)[0].value
        } else if (t.kind === 'sheet') {
          const v = await request({
            dept: d.id,
            rev: String(rev),
            metric: t.id,
            from,
            to,
          })
          note = v.note || ''
          a = v.x
          b = v.prior
        }
        if (t.kind === 'db') {
          const metric = (r: Row) => {
            const rows = (t.metric === 'pass' ? r.checks : r.tasks)?.filter(
              (v: Row) => v.department === d.name,
            )
            if (!rows?.length) return null
            return t.metric === 'pass'
              ? rows.reduce((n: number, v: Row) => n + Number(v.pass), 0)
              : t.metric === 'done'
                ? rows.filter((v: Row) => v.reportDone).length
                : rows.length
          }
          a = metric(data)
          const q = new URLSearchParams(query)
          q.set('from', period.from)
          q.set('to', period.to)
          q.set('department', d.name)
          const res = await fetch('/api/modules?' + q, { cache: 'no-store' })
          const prior = await res.json()
          if (
            !res.ok ||
            !prior.ok ||
            prior.filters.department !== d.name ||
            prior.filters.person
          )
            throw Error('Không đọc được kỳ trước trong phạm vi hiện tại.')
          b = metric(prior)
        }
        if (a == null || !Number.isFinite(a))
          throw Error(note + ' Chưa có giá trị hợp lệ trong kỳ này.')
        if (t.formula.includes('y') && (!y.trim() || (b != null && !py.trim())))
          throw Error('Nhập đủ giá trị y.')
        blocks = [
          performance(
            t,
            from,
            to,
            a,
            Number(y),
            b == null ? undefined : calculate(t.formula, b, Number(py)),
          ),
        ]
      }
      if (note)
        blocks = blocks.map((b) => ({
          ...b,
          analysis: b.analysis + ' ' + note,
        }))
      const signature = JSON.stringify([
        d.id,
        t.kind,
        t.direct
          ? t.id
          : t.kind === 'web'
            ? t.url
            : t.kind === 'db'
              ? 'db'
              : t.origin,
        t.metric,
        t.column,
        t.denominator,
        t.formula,
      ])
      update({
        signature,
        customData,
        html,
        period: [from, to],
        selected: t.includePpt === true && blocks.length > 0,
        blocks: blocks.map((b) => ({
          ...b,
          title:
            (data.filters.department ? '' : d.name + ' · ') +
            (custom && (from !== reportFrom || to !== reportTo)
              ? from + ' – ' + to + ' · '
              : '') +
            b.title,
        })),
      })
      invalidate(false)
      if (customData !== undefined && !blocks.length) {
        say('Đã chạy mẫu HTML riêng. Cần bảng chuẩn để ghép giao ban.')
        return
      }
      say(
        (raw.trim() ? 'Đã dùng dữ liệu dán. ' : '') +
          (t.includePpt
            ? 'Đã chọn ghép vào báo cáo PowerPoint.'
            : 'Đã tải báo cáo.'),
      )
    } catch (e) {
      say(
        String(e) +
          (t.kind === 'web' && !t.direct
            ? ' Nếu Google yêu cầu đăng nhập, hãy giữ quyền riêng tư và dùng JSON.'
            : ''),
      )
    } finally {
      lock(false)
    }
  }
  return (
    <details open>
      <summary>{custom ? d.name : t.name}</summary>
      <fieldset disabled={busy} onChange={clearResult}>
        {custom && (
          <div className="program-dates">
            <label>
              Từ ngày
              <input
                type="date"
                value={from}
                onChange={(e) => {
                  setDates([e.target.value, to])
                  embed('')
                  say('')
                }}
              />
            </label>
            <label>
              Đến ngày
              <input
                type="date"
                value={to}
                onChange={(e) => {
                  setDates([from, e.target.value])
                  embed('')
                  say('')
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setDates([reportFrom, reportTo])
                embed('')
                clearResult()
                say('')
              }}
            >
              Dùng kỳ giao ban
            </button>
          </div>
        )}
        {t.kind === 'sheet' && (
          <details>
            <summary>Đọc tại máy nếu Google chưa kết nối</summary>
            <p>
              Dán cột {t.date} và các cột cần tính, gồm tiêu đề và hai kỳ. Bỏ
              trống để đọc trực tiếp. Chỉ dán dữ liệu cần thiết.
            </p>
            <textarea
              aria-label="Dữ liệu tab"
              value={raw}
              onChange={(e) => input(e.target.value)}
            />
          </details>
        )}
        {t.direct ? (
          <details>
            <summary>Dán dữ liệu nếu Sheets chưa kết nối</summary>
            <p>
              Sao chép từ ô A1 gồm tiêu đề và đúng vị trí cột. Chỉ dùng dữ liệu
              cần thiết, bỏ thông tin nhận dạng. Dữ liệu dán được gửi đến máy
              chủ để tính, không lưu vào mẫu.
            </p>
            <textarea
              aria-label="Dữ liệu cho tập lệnh"
              value={raw}
              maxLength={2000000}
              onChange={(e) => input(e.target.value)}
            />
          </details>
        ) : t.kind === 'web' ? (
          <>
            <button
              type="button"
              disabled={!period.from}
              onClick={() => {
                embed(url)
                clearResult()
                say('Nếu Google chặn hiển thị, hãy mở báo cáo tổ ở thẻ mới.')
              }}
            >
              Xem trong phần mềm
            </button>
            <a href={url} target="_blank" rel="noreferrer">
              Mở báo cáo tổ ↗
            </a>
            <textarea
              aria-label="JSON"
              maxLength={500000}
              placeholder="Dán JSON nếu Google yêu cầu đăng nhập"
              value={raw}
              onChange={(e) => input(e.target.value)}
            />
          </>
        ) : (
          <>
            {t.kind === 'manual' && (
              <>
                <label>
                  Kỳ này
                  <input
                    type="number"
                    value={x}
                    onChange={(e) => setX(e.target.value)}
                  />
                </label>
                <label>
                  Kỳ trước
                  <input
                    type="number"
                    value={prev}
                    onChange={(e) => setPrev(e.target.value)}
                  />
                </label>
              </>
            )}
            {t.formula.includes('y') && (
              <>
                <label>
                  y kỳ này
                  <input
                    type="number"
                    value={y}
                    onChange={(e) => setY(e.target.value)}
                  />
                </label>
                <label>
                  y kỳ trước
                  <input
                    type="number"
                    value={py}
                    onChange={(e) => setPy(e.target.value)}
                  />
                </label>
              </>
            )}
            <small>
              Đối chiếu {period.from} – {period.to}
            </small>
          </>
        )}
        <button type="button" onClick={read}>
          {custom && !t.direct
            ? 'Tải JSON để ghép giao ban'
            : custom
              ? 'Lọc và xem báo cáo'
              : 'Kiểm tra và tải số liệu'}
        </button>
      </fieldset>
      <p role="status">{msg}</p>
      {embedded === url && dirty && (
        <iframe
          className="program-frame"
          sandbox="allow-scripts allow-same-origin allow-forms"
          referrerPolicy="no-referrer"
          src={embedded}
          title={t.name}
        />
      )}
      {record && !dirty && (
        <>
          {record.blocks.length > 0 && (
            <label>
              Ghép vào báo cáo PowerPoint
              <input
                type="checkbox"
                checked={record.selected}
                disabled={busy}
                onChange={(e) => toggle(e.target.checked)}
              />
            </label>
          )}
          {record.html?.trim() && (
            <iframe
              className="program-frame"
              title={t.name}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              srcDoc={reportDocument(record.html, {
                team,
                from,
                to,
                data: record.customData,
                blocks: record.blocks,
              })}
            />
          )}
          {!record.html?.trim() && record.blocks.length > 0 && (
            <details open={!record.html?.trim()}>
              <summary>Dữ liệu giao ban và PowerPoint</summary>
              {record.blocks.map((b, i) => (
                <article key={i}>
                  <b>{b.title}</b>
                  <ReportLayout b={b} t={t} />
                  <p>{b.analysis}</p>
                  <p>{b.action}</p>
                </article>
              ))}
            </details>
          )}
        </>
      )}
    </details>
  )
}

export function reportDocument(
  html: string,
  packet: Packet & { data?: unknown },
) {
  const json = JSON.stringify(packet)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
  const head =
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'\">"
  return (
    '<!doctype html>' +
    head +
    '<script>window.REPORT_DATA=' +
    json +
    '</script>' +
    html.replace(/<\?!=?\s*json\s*\?>|<\?=\s*json\s*\?>/g, () => json)
  )
}

function ReportLayout({ b, t }: { b: Block; t: Template }) {
  const rgb = [1, 3, 5].map(
    (i) => Number.parseInt(t.accent.slice(i, i + 2), 16) / 255,
  )
  const [r, g, blue] = rgb.map((v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  )
  const ink = 0.2126 * r + 0.7152 * g + 0.0722 * blue > 0.179 ? '#000' : '#fff'
  const chart = b.chart && t.placement !== 'hidden' && (
    <Trend b={b} color={t.accent} />
  )
  return (
    <>
      {t.placement === 'before' && chart}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ minWidth: b.columns.length * 98 }}>
          <thead>
            <tr>
              {b.columns.map((v, j) => (
                <th key={j} style={{ background: t.accent, color: ink }}>
                  {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, j) => (
              <tr key={j}>
                {r.map((v, k) => (
                  <td key={k}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {t.placement !== 'before' && chart}
    </>
  )
}

function Trend({ b, color }: { b: Block; color: string }) {
  const { label, value } = chartFields(b.columns)
  const values = b.rows.map((r) => Number(r[value])),
    lo = Math.min(0, ...values),
    hi = Math.max(0, ...values),
    w = 300 / values.length
  const y = (v: number) => 76 - ((v - lo) * 64) / (hi - lo || 1)
  return (
    <svg
      viewBox="0 0 320 90"
      style={{ maxWidth: 480, width: '100%' }}
      aria-label={b.title}
    >
      <path d={'M10 ' + y(0) + 'h300'} stroke="#829db2" />
      {b.chart === 'line' && (
        <polyline
          points={values
            .map((v, i) => [10 + w * (i + 0.5), y(v)].join(','))
            .join(' ')}
          fill="none"
          stroke={color}
          strokeWidth={2}
        />
      )}
      {values.map((v, i) => (
        <g key={i}>
          <title>
            {b.rows[i][label]} · {v}
          </title>
          {b.chart === 'bar' ? (
            <rect
              x={10 + i * w + w * 0.2}
              y={Math.min(y(0), y(v))}
              height={Math.abs(y(v) - y(0))}
              width={w * 0.6}
              fill={color}
            />
          ) : (
            <circle cx={10 + w * (i + 0.5)} cy={y(v)} r="3" fill={color} />
          )}
        </g>
      ))}
    </svg>
  )
}
