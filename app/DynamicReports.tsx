'use client'
import { useEffect, useState, useRef } from 'react'
import {
  directScript,
  source,
  template,
  validate,
  performance,
  calculate,
  cycles,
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
function useDirectory() {
  const [teams, set] = useState<Dept[]>([]),
    [error, fail] = useState('')
  useEffect(() => {
    let live = true
    request()
      .then((r) => {
        if (live) set(r.depts)
      })
      .catch((e) => {
        if (live) fail(String(e))
      })
    return () => {
      live = false
    }
  }, [])
  return { teams, error }
}
export function DynamicSettings({
  initialDept = '',
}: { initialDept?: string } = {}) {
  const started = useRef(false)
  const { teams, error } = useDirectory()
  const savedSources = useRef(new Set<string>()),
    savedTemplates = useRef(new Set<string>())
  const [id, pick] = useState(''),
    [config, set] = useState<Config>({ templates: [], sources: [] }),
    [rev, version] = useState(-1),
    [msg, say] = useState(''),
    [busy, lock] = useState(false),
    [dirty, mark] = useState(false)
  async function load(dept: string, n = '') {
    if (!dept || (dirty && !confirm('Bỏ các thay đổi chưa lưu?'))) return
    lock(true)
    try {
      const d = await request({ dept, edit: '1', rev: n })
      pick(dept)
      savedSources.current = new Set(d.config.sources.map((s: Source) => s.id))
      savedTemplates.current = new Set(
        d.config.templates.map((t: Template) => t.id),
      )
      set(d.config)
      if (!n) version(d.rev)
      mark(!!n)
      say(
        n
          ? 'Đang xem bản ' + n + '. Lưu để tạo phiên bản mới.'
          : 'Đã mở bản ' + d.rev,
      )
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
  async function save() {
    lock(true)
    try {
      const missing = config.sources.findIndex((s) => !s.name.trim())
      if (missing >= 0)
        throw Error(
          'Nguồn thứ ' +
            (missing + 1) +
            ' chưa có tên. Nhập tên hoặc bấm Xóa nguồn mới.',
        )
      const empty = config.templates.findIndex((t) => !t.name.trim())
      if (empty >= 0)
        throw Error(
          'Mẫu thứ ' + (empty + 1) + ' chưa có tên. Nhập tên hoặc xóa mẫu mới.',
        )
      validate(config)
      const r = await request({ dept: id, edit: '1' }, { rev, config })
      savedSources.current = new Set(config.sources.map((s) => s.id))
      savedTemplates.current = new Set(config.templates.map((t) => t.id))
      version(r.rev)
      say('Đã lưu phiên bản ' + r.rev + '. Mở lại Báo cáo tổ để cập nhật.')
      mark(false)
    } catch (e) {
      say(String(e))
    } finally {
      lock(false)
    }
  }
  function change(next: Config) {
    set(next)
    mark(true)
    say('Thay đổi chưa lưu.')
  }
  const { templates, sources } = config
  function field(
    r: Template | Source,
    key: string,
    label: string,
    options?: Record<string, string>,
  ) {
    const value = (r as Row)[key]
    const update = (v: unknown) =>
      change(
        'metric' in r
          ? {
              sources,
              templates: templates.map((x) =>
                x === r ? { ...x, [key]: v } : x,
              ),
            }
          : {
              templates,
              sources: sources.map((x) => (x === r ? { ...x, [key]: v } : x)),
            },
      )
    return (
      <label>
        {label}
        {options ? (
          <select value={value} onChange={(e) => update(e.target.value)}>
            {Object.entries(options).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        ) : typeof value === 'boolean' ? (
          <input
            type="checkbox"
            checked={value}
            onChange={(e) => update(e.target.checked)}
          />
        ) : ['code', 'html', 'analysis', 'action'].includes(key) ? (
          <textarea
            rows={key === 'code' || key === 'html' ? 9 : 2}
            value={value}
            onChange={(e) => update(e.target.value)}
          />
        ) : (
          <input
            type={
              key === 'accent'
                ? 'color'
                : typeof value === 'number'
                  ? 'number'
                  : 'text'
            }
            value={value}
            onChange={(e) =>
              update(
                typeof value === 'number'
                  ? Number(e.target.value)
                  : e.target.value,
              )
            }
          />
        )}
      </label>
    )
  }
  function move(i: number, j: number) {
    const a = templates.slice()
    a.splice(j, 0, ...a.splice(i, 1))
    change({ sources, templates: a })
  }
  return (
    <section className="dyn panel-card">
      <h2>Đường link báo cáo theo bộ phận</h2>
      <p>
        <a
          href="/ngoai-khoa/bo-phan"
          onClick={(e) => {
            if (dirty && !confirm('Rời trang và bỏ thay đổi chưa lưu?'))
              e.preventDefault()
          }}
        >
          Danh mục bộ phận
        </a>{' '}
        · Mỗi mã bộ phận có nguồn, mẫu và lịch sử riêng. Đổi tên trong danh mục
        vẫn giữ các phiên bản đã lưu.
      </p>
      <details className="report-guide">
        <summary>Hướng dẫn cài đặt và chạy thử</summary>
        <ol>
          <li>
            Chọn bộ phận. Mở nguồn đã có để sửa đường dẫn. Chỉ thêm nguồn khi
            cần bộ dữ liệu khác.
          </li>
          <li>
            Với Google Sheets, mở đúng tab, sao chép liên kết có gid và điền
            chính xác tên tab cùng tiêu đề cột ngày. Giữ quyền riêng tư của bảng
            tính.
          </li>
          <li>
            Mở mẫu để chọn nguồn, cách tính, đơn vị, chu kỳ và chỉ tiêu. Ví dụ
            với Tổ Dụng cụ, mở Khối lượng xử lý, kiểm tra đơn vị bộ và chu kỳ
            Ngày.
          </li>
          <li>
            Dùng “Thêm báo cáo bằng tập lệnh”. Dán URL /exec đã triển khai hoặc
            dùng liên kết Google Sheets có gid với Code.gs và Index.html. Chọn
            ngày riêng cho từng mẫu. Không dán mật khẩu hoặc khóa truy cập.
          </li>
          <li>
            Với Supabase, chọn chỉ số công việc hoặc giám sát. Với nhập thủ
            công, nhập giá trị kỳ này và kỳ trước khi thử.
          </li>
          <li>
            Chọn Lưu phiên bản mới. Mở Chạy thử dưới tên mẫu, chọn ngày và chạy.
            Nếu không đọc được Sheets, kiểm tra quyền, gid và cột ngày. Nếu Web
            App yêu cầu đăng nhập, mở liên kết rồi dán JSON của đúng kỳ.
          </li>
          <li>
            Khi kết quả đúng, bật mẫu trong báo cáo tổ và lưu lại. Mở Báo cáo
            tổ, tải số liệu rồi chọn ghép vào giao ban và PowerPoint. Để phục
            hồi, chọn bản cũ trong Lịch sử rồi lưu thành bản mới.
          </li>
        </ol>
      </details>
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
          <option key={d.id} value={d.id}>
            {d.name} · {d.id}
          </option>
        ))}
      </select>
      {id && (
        <h3>
          {teams.find((d) => d.id === id)?.name} · {sources.length} nguồn ·{' '}
          {templates.filter((t) => t.enabled).length}/{templates.length} mẫu
          đang bật
        </h3>
      )}
      <p role="status">{error || msg}</p>
      {id && (
        <fieldset key={id} disabled={busy}>
          <button disabled={!dirty} onClick={save}>
            Lưu phiên bản mới
          </button>
          <select
            aria-label="Lịch sử"
            value=""
            onChange={(e) => load(id, e.target.value)}
          >
            <option disabled value="">
              Lịch sử · {rev} bản
            </option>
            {Array.from({ length: rev }, (_, i) => (
              <option key={i} value={rev - i}>
                Bản {rev - i}
              </option>
            ))}
          </select>
          <div className="script-nav">
            {templates
              .filter(
                (t) =>
                  t.script ||
                  sources.some((s) => s.id === t.source && s.kind === 'web'),
              )
              .map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => {
                    const box = document.getElementById(
                      'template-' + t.id,
                    ) as HTMLDetailsElement | null
                    if (box) {
                      box.open = true
                      box.scrollIntoView({ block: 'start' })
                    }
                  }}
                >
                  {t.name || 'Mẫu mới'} · {t.enabled ? 'Đang bật' : 'Đang tắt'}
                </button>
              ))}
          </div>
          <h3>1. Danh mục nguồn</h3>
          {sources.map((s) => (
            <details key={s.id} open={s.kind === 'sheet'}>
              <summary>
                {s.name || 'Nguồn mới'} ·{' '}
                {templates.filter((t) => t.source === s.id).length} mẫu
              </summary>
              {!savedSources.current.has(s.id) && (
                <button
                  type="button"
                  onClick={() => {
                    if (templates.some((t) => t.source === s.id)) {
                      say(
                        'Hãy chuyển các mẫu dùng nguồn này sang nguồn khác hoặc xóa mẫu mới trước.',
                      )
                      return
                    }
                    if (confirm('Chỉ xóa nguồn mới chưa lưu này?'))
                      change({
                        templates,
                        sources: sources.filter((v) => v.id !== s.id),
                      })
                  }}
                >
                  Xóa nguồn mới
                </button>
              )}
              {field(s, 'name', 'Tên nguồn')}
              {field(s, 'kind', 'Loại', {
                sheet: 'Google Sheets riêng tư',
                web: 'Apps Script',
                db: 'Supabase · báo cáo đã phân quyền',
                manual: 'Nhập thủ công',
              })}
              {s.kind === 'sheet' && (
                <>
                  {field(s, 'sheet', 'Đường dẫn Google Sheets')}
                  {field(s, 'tab', 'Tên sheet nguồn')}
                  {field(s, 'date', 'Cột ngày')}
                  {templates
                    .filter((t) => t.source === s.id && !t.script)
                    .map((t) => (
                      <div key={t.id}>
                        <strong>{t.name}</strong>
                        {field(
                          t,
                          'target',
                          'Mục tiêu (' +
                            t.unit +
                            (t.quality
                              ? ''
                              : '/' + cycles[t.cycle]?.toLowerCase()) +
                            ')',
                        )}
                      </div>
                    ))}
                  <small>
                    Chỉ tiêu này dùng chung với mẫu bên dưới. Kiểm tra tên tab
                    và gid khi đổi đường dẫn.
                  </small>
                </>
              )}
              {s.kind === 'web' && (
                <>
                  {field(s, 'sheet', 'Google Sheets liên kết (nếu có)')}
                  {field(s, 'url', 'Web App dùng chung /exec')}
                </>
              )}
            </details>
          ))}
          <button
            onClick={() =>
              change({
                templates,
                sources: [...sources, { ...source, id: crypto.randomUUID() }],
              })
            }
          >
            Thêm nguồn
          </button>
          <h3>2. Mẫu báo cáo và tập lệnh</h3>
          {templates.map((t, i) => {
            const kind = sources.find((s) => s.id === t.source)?.kind
            return (
              <details key={t.id} id={'template-' + t.id}>
                <summary>
                  {i + 1}. {t.name || 'Mẫu mới'} ·{' '}
                  {t.enabled ? 'Đang dùng' : 'Đang tắt'}
                </summary>
                {!savedTemplates.current.has(t.id) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Chỉ xóa mẫu mới chưa lưu này?'))
                        change({
                          sources,
                          templates: templates.filter((v) => v.id !== t.id),
                        })
                    }}
                  >
                    Xóa mẫu mới
                  </button>
                )}
                {dirty ? (
                  <small>Lưu phiên bản mới để chạy thử.</small>
                ) : (
                  <Trial
                    key={id + '-' + rev + '-' + t.id}
                    t={t}
                    source={sources.find((s) => s.id === t.source)}
                    d={teams.find((d) => d.id === id)!}
                    rev={rev}
                  />
                )}
                {field(t, 'name', 'Tên mẫu')}
                {field(t, 'enabled', 'Bật trong báo cáo tổ')}
                {field(t, 'source', 'Nguồn', {
                  '': 'Chọn nguồn',
                  ...Object.fromEntries(sources.map((s) => [s.id, s.name])),
                })}
                {kind !== 'web' && field(t, 'script', 'Dùng tập lệnh riêng')}
                {t.script || kind === 'web' ? (
                  <ScriptEditor
                    key={t.id}
                    template={t}
                    dept={id}
                    source={sources.find((s) => s.id === t.source)}
                    update={(patch) =>
                      change({
                        sources,
                        templates: templates.map((v) =>
                          v === t ? { ...v, ...patch } : v,
                        ),
                      })
                    }
                  />
                ) : (
                  <>
                    {kind === 'sheet' && (
                      <>
                        {field(t, 'metric', 'Cách tính', {
                          count: 'Đếm dòng',
                          sum: 'Tổng',
                          distinct: 'Đếm khác nhau',
                          ratio: 'Tỷ lệ %',
                        })}
                        {t.metric !== 'count' &&
                          field(t, 'column', 'Cột giá trị')}
                        {t.metric === 'ratio' &&
                          field(t, 'denominator', 'Cột mẫu số')}
                      </>
                    )}
                    {kind === 'db' &&
                      field(t, 'metric', 'Chỉ số', {
                        count: 'Số công việc',
                        done: 'Số hoàn thành',
                        pass: 'Lượt tiêu chí đạt',
                      })}
                    {field(t, 'unit', 'Đơn vị')}
                    {field(
                      t,
                      'quality',
                      'Chất lượng chuyên môn (mục tiêu cố định)',
                    )}
                    {field(t, 'cycle', 'Chu kỳ', cycles)}
                    {field(t, 'target', 'Chỉ tiêu')}
                    {field(t, 'weight', 'Điểm khi đạt')}
                    {field(t, 'bonus', 'Thưởng vượt')}
                    {field(
                      t,
                      'formula',
                      'Công thức · x là kết quả, y là số nhập bổ sung',
                    )}
                    {field(t, 'chart', 'Biểu đồ', {
                      line: 'Đường',
                      bar: 'Cột',
                    })}
                    <small>
                      Ví dụ x * 100 / y. Chỉ tiêu khối lượng phân bổ theo ngày
                      lịch. Điểm bằng tỷ lệ đạt tối đa 100% nhân trọng số, cộng
                      thưởng nếu vượt. Không ghi vào KPI.
                    </small>
                  </>
                )}
                <details className="report-guide">
                  <summary>
                    Bố cục và cột hiển thị · {t.name || 'Mẫu mới'}
                  </summary>
                  {!(t.script || kind === 'web') ? (
                    <>
                      <p>
                        Luôn hiển thị kỳ và kết quả. Chọn thêm các cột cần đưa
                        vào bảng và PowerPoint.
                      </p>
                      {field(t, 'dates', 'Từ ngày và Đến ngày')}
                      {field(t, 'showGoal', 'Mục tiêu')}
                      {field(t, 'showRate', 'Tỷ lệ đạt (%)')}
                      {field(
                        t,
                        'showDelta',
                        'Chênh lệch kỳ này so với kỳ trước',
                      )}
                    </>
                  ) : (
                    <p>
                      Mẫu riêng dùng bố cục trong Index.html hoặc trang /exec.
                      Cài đặt dưới đây dành cho bảng dữ liệu chuẩn.
                    </p>
                  )}
                  {field(t, 'accent', 'Màu tiêu đề và biểu đồ trên web')}
                  {field(t, 'placement', 'Biểu đồ trên web', {
                    before: 'Trên bảng',
                    after: 'Dưới bảng',
                    hidden: 'Ẩn biểu đồ cả khi xuất',
                  })}
                  {!(t.script || kind === 'web') && <LayoutPreview t={t} />}
                </details>
                {field(t, 'analysis', 'Nhận xét')}
                {field(t, 'action', 'Hướng khắc phục')}
                <button disabled={!i} onClick={() => move(i, i - 1)}>
                  Lên
                </button>
                <button
                  disabled={i === templates.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  Xuống
                </button>
                <button
                  onClick={() =>
                    change({
                      sources,
                      templates: [
                        ...templates,
                        {
                          ...t,
                          id: crypto.randomUUID(),
                          name: t.name + ' (sao chép)',
                          enabled: false,
                        },
                      ],
                    })
                  }
                >
                  Sao chép mẫu
                </button>
              </details>
            )
          })}
          <button
            onClick={() =>
              change({
                sources,
                templates: [
                  ...templates,
                  {
                    ...template,
                    id: crypto.randomUUID(),
                    source: sources[0]?.id || '',
                  },
                ],
              })
            }
          >
            Thêm mẫu
          </button>
          <button
            type="button"
            onClick={() => {
              const key = crypto.randomUUID()
              const n = templates.length + 1
              const templateId = crypto.randomUUID()
              requestAnimationFrame(() => {
                const box = document.getElementById(
                  'template-' + templateId,
                ) as HTMLDetailsElement | null
                if (box) {
                  box.open = true
                  box.scrollIntoView({ block: 'start' })
                }
              })
              change({
                sources: [
                  ...sources,
                  { ...source, id: key, name: 'Apps Script ' + n, kind: 'web' },
                ],
                templates: [
                  ...templates,
                  {
                    ...template,
                    id: templateId,
                    enabled: true,
                    name: 'Báo cáo tập lệnh ' + n,
                    script: true,
                    source: key,
                  },
                ],
              })
            }}
          >
            + Thêm báo cáo bằng tập lệnh
          </button>
          <button disabled={!dirty} onClick={save}>
            Lưu phiên bản mới
          </button>
          <p role="status">{msg}</p>
        </fieldset>
      )}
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
      {error ||
        (!list.length
          ? 'Chưa có bộ phận phù hợp.'
          : 'Kiểm tra và tải từng mẫu. Đánh dấu mẫu cần ghép trước khi xuất.')}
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
        <p>
          Chưa có mẫu đang bật. Kiểm tra nguồn và trạng thái trong Cài đặt → Báo
          cáo động.
        </p>
      )}
      {!!cfg.draft && (
        <p>{cfg.draft} mẫu đang tắt. Mở Cài đặt để bật mẫu cần dùng.</p>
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
function Trial({
  t,
  source,
  d,
  rev,
}: {
  t: Template
  source?: Source
  d: Dept
  rev: number
}) {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date())
  const [from, start] = useState(today.slice(0, 8) + '01'),
    [to, end] = useState(today)
  const [result, set] = useState<{ key: string; value: Loaded }>()
  const record = result?.key === from + to ? result.value : undefined
  const kind = t.script ? 'web' : source?.kind
  const direct = directScript(t, source)
  const url = t.url || source?.url || ''
  return (
    <details className="report-guide">
      <summary>
        Chạy thử · {t.name} · v{rev}
      </summary>
      <label>
        Từ ngày
        <input
          type="date"
          value={from}
          onChange={(e) => {
            start(e.target.value)
            set(undefined)
          }}
        />
      </label>
      <label>
        Đến ngày
        <input
          type="date"
          value={to}
          onChange={(e) => {
            end(e.target.value)
            set(undefined)
          }}
        />
      </label>
      <p>Chỉ xem thử. Không ghi vào KPI, giao ban hoặc PowerPoint.</p>
      {!source || !kind ? (
        <p>Chọn nguồn và lưu lại.</p>
      ) : kind === 'web' && !url && !direct ? (
        <p>Cần đường dẫn Sheets và Code.gs hoặc URL /exec.</p>
      ) : !from || !to || from > to ? (
        <p>Kiểm tra lại kỳ thử.</p>
      ) : (
        <ItemView
          key={from + to}
          trial
          d={d}
          from={from}
          to={to}
          rev={rev}
          t={{
            ...t,
            kind,
            direct,
            url,
            sourceName: source.name,
            date: source.date,
            origin: source.id,
          }}
          data={{ filters: { department: d.name } }}
          query={new URLSearchParams({
            module: 'reports',
            department: d.name,
            from,
            to,
          }).toString()}
          record={record}
          update={(value) => set({ key: from + to, value })}
        />
      )}
    </details>
  )
}
function ItemView({
  trial = false,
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
  trial?: boolean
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
  const [from, to] = custom && !trial ? dates : [reportFrom, reportTo]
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
  async function read() {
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
            ...(trial ? { trial: '1' } : {}),
          },
          raw.trim() ? { text: raw } : undefined,
        )
        if (Object.hasOwn(result.packet, 'data')) {
          customData = result.packet.data
          blocks = []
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
        blocks = validatePacket(JSON.parse(text), team, from, to).blocks.map(
          (b) => ({
            ...b,
            chart: t.placement === 'hidden' ? undefined : b.chart,
            analysis: t.analysis || b.analysis,
            action: t.action || b.action,
          }),
        )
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
            ...(trial ? { trial: '1' } : {}),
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
          if (trial) {
            const res = await fetch('/api/modules?' + query, {
              cache: 'no-store',
            })
            const current = await res.json()
            if (
              !res.ok ||
              !current.ok ||
              current.filters.department !== d.name ||
              current.filters.person
            )
              throw Error('Không đọc được số liệu của tổ trong kỳ thử.')
            a = metric(current)
          } else a = metric(data)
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
        selected: false,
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
      if (customData !== undefined) {
        say('Đã chạy mẫu HTML riêng. Cần bảng chuẩn để ghép giao ban.')
        return
      }
      say(
        trial
          ? raw.trim()
            ? 'Đã tính từ dữ liệu dán. Chưa xác minh kết nối.'
            : 'Đã chạy thử bản đã lưu.'
          : raw.trim()
            ? 'Đã dùng dữ liệu dán. Kiểm tra kết quả trước khi ghép.'
            : 'Đã kiểm tra. Chọn ghép để đưa kết quả vào báo cáo.',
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
      <summary>
        {t.name} · {t.sourceName} · v{rev}
      </summary>
      <fieldset
        disabled={busy || record?.selected}
        onChange={() => invalidate(true)}
      >
        {custom && !trial && (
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
                invalidate(true)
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
                invalidate(true)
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
            : trial
              ? 'Chạy thử'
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
          {!trial && record.blocks.length > 0 && (
            <label>
              Ghép vào giao ban và PowerPoint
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
          {record.blocks.length > 0 && (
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

function LayoutPreview({ t }: { t: Template }) {
  const example = performance(
    { ...t, formula: 'x', target: 100, cycle: 'week', quality: false },
    '2026-12-07',
    '2026-12-13',
    95,
    0,
    80,
  )
  return (
    <div>
      <p>Xem trước bố cục · Số liệu minh họa, chỉ tiêu 100 mỗi tuần</p>
      <ReportLayout b={example} t={t} />
    </div>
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
