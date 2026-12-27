'use client'
import { useEffect, useState, useRef, useMemo } from 'react'
import {assembleReportPacket,recordForPeriod,recordsForPeriod,type LoadedReport as Loaded} from '../lib/report-period-isolation'
import {
  performance,
  calculate,
  type Config,
  type Source,
  type Template,
} from '../lib/dynamic'
import {
  validReportDates,
  chartFields,
  previousPeriod,
  validatePacket,
  type Packet,
  type Block,
} from '../lib/team-script'
import { activeDepartment } from '../lib/department-catalog'
import { sourceMetrics } from '../lib/source-metrics'
import './dynamic.css'
import {initial,monitorBlocks,type Choice} from '../lib/monitor115'
import {Monitor} from './Monitor115'
import {TodayOptions} from './Today115'
import { ScriptEditor } from './TeamScripts'
import {reportDocument} from '../lib/report-document'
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
  const [monitorDept,monitor]=useState('')
  const [teams, set] = useState<Dept[]>([]),
    [error, fail] = useState('')
  useEffect(() => {
    let live = true
    let sequence = 0
    function refresh() {
      const ticket = ++sequence
      void (settings ? settingsDirectory() : request({configured:'1'}))
        .then((r) => {
          if (live && ticket === sequence) {
            set(r.depts)
            monitor('monitorDept' in r?String(r.monitorDept||''):'')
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
  return { teams, error, monitorDept }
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
      try {
        localStorage.setItem(
          'ksnk:report-revision',
          JSON.stringify({ dept: id, rev: r.rev }),
        )
      } catch {
        /* Storage may be disabled. */
      }
      window.dispatchEvent(new CustomEvent('ksnk:report-saved', { detail: id }))
      mark(false)
      say('Đã lưu và áp dụng. Mở lại báo cáo để tải mẫu mới.')
    } finally {
      lock(false)
    }
  }
  return (
    <section className="dyn panel-card simple-settings">
      <h2>Đường link báo cáo theo bộ phận</h2>
      <TodayOptions/>
      <p>Tổ Giám sát dùng phiếu nội bộ theo quyền. Nếu dùng Google Sheets thay thế, chọn bảng có một dòng cho mỗi phiếu và dùng hai tệp mẫu bên dưới.</p>
      <p><a href="/mau-giam-sat/Code.gs" download>Code.gs</a> · <a href="/mau-giam-sat/Index.html" download>Index.html</a></p>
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
          dept={id}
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
export function DynamicPanel({
  extra,
  data,
  query,
  change,
  generalReady = true,
}: {
  extra?: React.ReactNode
  data: Row
  query: string
  change: (packet?: Packet) => void
  generalReady?: boolean
}) {
  const { teams, error,monitorDept } = useDirectory()
  const { department, from, to } = data.filters
  const [opened, set] = useState<string[]>([])
  const [records, keep] = useState<Record<string, Loaded>>({})
  const latest = useRef(records)
  const [revisions, refresh] = useState<Record<string, number>>({})
  const publish = useRef(change)
  publish.current = change
  const context = useRef({team:'all',label:'Toàn khoa',from,to})
  context.current = {team:teams.find(d=>d.name===department)?.id||'all',label:department||'Toàn khoa',from,to}
  const visibleRecords = recordsForPeriod(records,from,to)
  const generalReadyRef=useRef(generalReady)
  generalReadyRef.current=generalReady
  useEffect(() => {
    function invalidate(dept: string) {
      if (!dept) return
      const next = Object.fromEntries(
        Object.entries(latest.current).filter(
          ([id]) => !id.startsWith(dept + '/'),
        ),
      )
      latest.current = next
      keep(next)
      publish.current(assembleReportPacket(next,context.current))
      refresh((r) => ({ ...r, [dept]: (r[dept] || 0) + 1 }))
    }
    function storage(e: StorageEvent) {
      if (e.key === 'ksnk:report-revision' && e.newValue) {
        try {
          invalidate(JSON.parse(e.newValue).dept)
        } catch {}
      }
    }
    function local(e: Event) {
      invalidate((e as CustomEvent).detail)
    }
    window.addEventListener('storage', storage)
    window.addEventListener('ksnk:report-saved', local)
    return () => {
      window.removeEventListener('storage', storage)
      window.removeEventListener('ksnk:report-saved', local)
    }
  }, [])
  useEffect(()=>{
    const next=Object.fromEntries(Object.entries(recordsForPeriod(latest.current,from,to)).filter(([,r])=>generalReady||r.independent===true))
    if(Object.keys(next).length!==Object.keys(latest.current).length){latest.current=next;keep(next)}
    publish.current(assembleReportPacket(next,context.current))
  },[department,from,to,teams,generalReady])
  function update(id: string, item: Loaded) {
    const ctx=context.current
    if(!recordForPeriod(item,ctx.from,ctx.to)||(!generalReadyRef.current&&!item.independent))return
    const next={...recordsForPeriod(latest.current,ctx.from,ctx.to),[id]:item}
    const packet=assembleReportPacket(next,ctx)
    latest.current=next
    keep(next)
    publish.current(packet)
  }
  const list = teams.filter((d) => (!department || d.name === department)&&!(data.homeOnly&&data.todayOptions?.monitor==='off'&&/Tổ Giám sát$/iu.test(d.name.trim()))&&!(data.homeOnly&&data.todayOptions?.cssd==='off'&&/Tổ Dụng cụ$/iu.test(d.name.trim())))
  const builtin=!!monitorDept&&(!department||department===monitorDept)&&generalReady&&Array.isArray(data.checks)&&(data.homeOnly?data.todayOptions?.monitor!=='off':data.summaryCharts)
  const monitorRows=useMemo(()=>{
    if(!builtin)return []
    const norm=(x:unknown)=>String(x||'').trim().replace(/\s+/g,' ').toLowerCase()
    const members=new Set((data.staff||[]).filter((p:Row)=>norm(p.department)===norm(monitorDept)).map((p:Row)=>norm(p.name)).filter(Boolean))
    return data.checks.filter((r:Row)=>members.has(norm(r.supervisor))||norm(r.department)===norm(monitorDept)) as Row[]
  },[builtin,data.staff,data.checks,monitorDept])
  const [chosen,setChosen]=useState<Choice>()
  const choice=chosen||{...initial,axis:data.todayOptions?.monitor==='person'?'staff':'supervisor'}
  function includeMonitor(c:Choice,selected:boolean){
    update(monitorItem,{signature:'monitor-internal',blocks:monitorBlocks(monitorRows,c),period:[from,to],selected})
  }
  const monitorItem='monitor-internal/1'
  const included=!!visibleRecords[monitorItem]?.selected
  if (!list.length&&!builtin) return error && !/quyền/i.test(error) ? <p role="status">{error}</p> : null
  return (
    <section className="dyn panel-card gb-performance">
      <h3>
        {data.homeOnly?'Báo cáo được cấp quyền':'Hiệu suất và báo cáo riêng'} {!data.homeOnly&&<span>
        {Object.values(visibleRecords).filter((r) => r.selected).length} mẫu đã chọn</span>}
      </h3>
      {extra}
      {builtin&&<section><Monitor title={'Tổ Giám sát · Hiệu suất nhân viên · '+from.split('-').reverse().join('/')+(to!==from?' – '+to.split('-').reverse().join('/'):'')} rows={monitorRows} current={choice} onChange={c=>{setChosen(c);if(included)includeMonitor(c,true)}}/>
      {data.canExport&&monitorRows.length>0&&<label><input type="checkbox" checked={included} onChange={e=>{
        includeMonitor(choice,e.target.checked)
      }}/> Ghép số liệu và biểu đồ Tổ Giám sát vào PowerPoint</label>}</section>}
      {error}
      {list.map((d) => (
        <div key={d.id}>
          {!data.homeOnly && !data.summaryCharts && !department && list.length>1 && (
            <button type="button" className="gb-team" aria-expanded={opened.includes(d.id)}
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
          {(data.homeOnly || data.summaryCharts || department || list.length===1 || opened.includes(d.id)) && (
            <Group
              key={revisions[d.id] || 0}
              {...{ d, from, to, data, query, records:visibleRecords, update, generalReady }}
            />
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
  generalReady,
}: {
  d: Dept
  from: string
  to: string
  data: Row
  query: string
  records: Record<string, Loaded>
  update: (id: string, v: Loaded) => void
  generalReady: boolean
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
        if (t.kind === 'web')
          return (
            <ProgramView
              today={data.homeOnly&&/Tổ (Dụng cụ|Giám sát)$/iu.test(d.name.trim())?from:''}
              hourly={data.todayOptions?.cssd==='hour'&&/Tổ Dụng cụ$/iu.test(d.name.trim())}
              always={!!data.summaryCharts||!!data.homeOnly}
              key={id}
              t={t}
              d={d}
              rev={cfg.rev}
              record={records[id]}
              update={(r) => update(id, r)}
            />
          )
        if(!generalReady)return null
        return (
          <ItemView
            key={JSON.stringify([id,from,to])}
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
type ProgramResult = Packet & { data?: unknown }
function ProgramView({
  today,hourly,always,
  t,
  d,
  rev,
  record,
  update,
}: {
  today:string;hourly:boolean;always:boolean
  t: Item
  d: Dept
  rev: number
  record?: Loaded
  update: (item: Loaded) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const team = t.legacy || d.id
  const [requestId, retry] = useState(0)
  const [period, setPeriod] = useState<{ from: string; to: string }|undefined>(today?{from:today,to:today}:undefined)
  const [error, fail] = useState('')
  const [busy, loading] = useState(false)
  const [view, show] = useState<{ html: string; packet: ProgramResult }>()
  const [raw, input] = useState('')
  const [manual, setManual] = useState('')
  const latest = useRef({ record, update })
  latest.current = { record, update }
  const signature = JSON.stringify([d.id, t.id, rev])
  const empty = () =>
    latest.current.update({ blocks: [], selected: false, signature, independent:true })
  useEffect(() => {
    if (!t.direct && !t.includePpt) return
    let live = true
    async function run() {
      loading(true)
      fail('')
      empty()
      try {
        let packet: ProgramResult,
          html = ''
        if (t.direct) {
          const res = await request(
            { dept: d.id, program: t.id, rev: String(rev), ...period },
            manual ? { text: manual } : undefined,
          )
          packet = res.packet
          html = res.html
        } else {
          const source=new URL(t.url)
          source.searchParams.set('format','json')
          if(today){source.searchParams.set('from',today);source.searchParams.set('to',today)}
          const res = await fetch(source.href, {
            credentials: 'omit',
            cache: 'no-store',
            signal: AbortSignal.timeout(12000),
          })
          if (!res.ok || !res.headers.get('content-type')?.includes('json'))
            throw Error('Web App chưa trả JSON cho PowerPoint.')
          packet = await res.json()
        }
        if (!live) return
        if (!validReportDates(packet.from, packet.to) || packet.team !== team)
          throw Error('Kiểm tra bộ phận và kỳ do tập lệnh trả về.')
        const blocks =
          Object.hasOwn(packet, 'data') && !packet.blocks?.length
            ? []
            : validatePacket(packet, team, packet.from, packet.to).blocks
        const prefix = d.name + ' · ' + packet.from + ' – ' + packet.to + ' · '
        latest.current.update({
          signature,
          independent:true,
          period: [packet.from, packet.to],
          selected: !!t.includePpt && !!blocks.length,
          blocks: blocks.map((b) => ({ ...b, title: prefix + b.title })),
        })
        if (t.direct) show({ html, packet })
        if (t.includePpt && !blocks.length && !Object.hasOwn(packet,'data'))
          fail('Cần dữ liệu bảng để ghép vào PowerPoint.')
      } catch (e) {
        if (live) {
          show(undefined)
          fail(
            (t.direct ? '' : 'Chưa ghép PowerPoint. ') +
              (e instanceof Error ? e.message : String(e)),
          )
        }
      } finally {
        if (live) loading(false)
      }
    }
    const timer = setTimeout(() => void run(), 30)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [
    d.id,
    t,
    rev,
    team,
    requestId,
    period,
    manual,
    signature,
  ])
  useEffect(() => {
    if (!t.direct) return
    function receive(e: MessageEvent) {
      if (
        !frame.current ||
        e.source !== frame.current.contentWindow ||
        e.origin !== 'null' ||
        e.data?.type !== 'ksnk:report-period' ||
        busy
      )
        return
      const { from, to } = e.data
      if (
        validReportDates(from, to) &&
        (from !== view?.packet.from || to !== view?.packet.to)
      ) {
        show(undefined)
        setPeriod({ from, to })
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [t.direct, busy, view])
  const frameDocument=useMemo(()=>{
    if(!view?.html)return undefined
    const init=today&&hourly&&view.packet.from===today&&view.packet.to===today?
     '<script>window.addEventListener("load",function(){const tab=Array.from(document.querySelectorAll("button,[role=tab]")).find(el=>el.textContent.trim().toLowerCase()==="theo giờ");if(tab)tab.click()},{once:true})</script>':''
    return reportDocument(view.html+init,view.packet)
  },[view,today,hourly])
  const remote=new URL(!t.direct&&t.url?t.url:'https://script.google.com','https://script.google.com')
  if(today){remote.searchParams.set('from',today);remote.searchParams.set('to',today);remote.searchParams.set('view',hourly?'hour':'day')}
  return (
    <article className="program-view">
      {!always&&<div className="gb-source"><b>{d.name} · {t.name}</b><small>Chọn kỳ trong mẫu này · Độc lập với bộ lọc chung</small></div>}
      {busy && <p role="status">Đang tải báo cáo…</p>}
      {!t.direct && (
        <>
          <iframe
            className="program-frame"
            title={d.name}
            sandbox="allow-scripts allow-same-origin allow-forms"
            referrerPolicy="no-referrer"
            src={today?remote.href:t.url}
          />
          <a href={t.url} target="_blank" rel="noreferrer">
            Mở báo cáo ở thẻ mới ↗
          </a>
        </>
      )}
      {view?.html && (
        <iframe
          className="program-frame"
          title={d.name}
          sandbox="allow-scripts"
          ref={frame}
          referrerPolicy="no-referrer"
          srcDoc={frameDocument}
        />
      )}
      {view &&
        !view.html &&
        view.packet.blocks.map((b, i) => <ReportLayout key={i} b={b} t={t} always={always} />)}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => {
              setManual('')
              retry((n) => n + 1)
            }}
          >
            Thử lại
          </button>
          {t.direct && !view && (
            <details>
              <summary>Dùng dữ liệu bổ sung khi nguồn lỗi</summary>
              <p>
                Chỉ dán các cột cần thiết từ A1, giữ đúng vị trí và bỏ thông tin
                nhận dạng. Dữ liệu được gửi đến máy chủ để tính.
              </p>
              <textarea
                aria-label="Dữ liệu bổ sung"
                value={raw}
                onChange={(e) => input(e.target.value)}
              />
              <button
                type="button"
                disabled={!raw.trim()}
                onClick={() => {
                  setManual(raw)
                  retry((n) => n + 1)
                }}
              >
                Chạy bằng dữ liệu dán
              </button>
            </details>
          )}
        </div>
      )}
      {manual && view && <small>Đang hiển thị dữ liệu dán.</small>}
      {record && record.blocks.length > 0 && !busy && (
        <label>
          Ghép vào báo cáo PowerPoint
          <input
            type="checkbox"
            checked={record.selected}
            onChange={(e) => update({ ...record, selected: e.target.checked })}
          />
        </label>
      )}
    </article>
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
  const activeRef=useRef(true)
  useEffect(()=>{activeRef.current=true;return()=>{activeRef.current=false}},[])
  const [dirty, invalidate] = useState(false),
    [raw, input] = useState(''),
    [x, setX] = useState(''),
    [y, setY] = useState(''),
    [prev, setPrev] = useState(''),
    [py, setPy] = useState(''),
    [msg, say] = useState(''),
    [busy, lock] = useState(false)
  const from = reportFrom,
    to = reportTo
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
  const autoStarted=useRef(false)
  useEffect(()=>{
    if(!data.summaryCharts||autoStarted.current||record||dirty||busy||!period.from||t.kind==='manual'||t.formula.includes('y'))return
    const timer=window.setTimeout(()=>{autoStarted.current=true;void read()},50)
    return ()=>window.clearTimeout(timer)
  },[data.summaryCharts,record,dirty,busy,period.from,t.kind,t.formula])
  async function read() {
    clearResult()
    lock(true)
    invalidate(true)
    say('Đang kiểm tra…')
    try {
      if (!period.from) throw Error('Chọn ngày bắt đầu và kết thúc.')
      let note = ''
      let blocks: Block[]
      {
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
          if(data.homeOnly){
            const now = new URLSearchParams(query)
            now.set('department',d.name)
            const current = await fetch('/api/modules?'+now,{cache:'no-store'})
            const json=await current.json()
            if(!current.ok||!json.ok||json.filters?.department!==d.name||json.filters?.person)throw Error('Không đọc được dữ liệu của tổ.')
            a=metric(json)
          }else a = metric(data)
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
        t.kind === 'db' ? 'db' : t.origin,
        t.metric,
        t.column,
        t.denominator,
        t.formula,
      ])
      if(!activeRef.current)return
      update({
        signature,
        period: [from, to],
        selected: t.includePpt === true && blocks.length > 0,
        blocks: blocks.map((b) => ({
          ...b,
          title: (data.filters.department ? '' : d.name + ' · ') + b.title,
        })),
      })
      invalidate(false)
      say(
        (raw.trim() ? 'Đã dùng dữ liệu dán. ' : '') +
          (t.includePpt
            ? 'Đã chọn ghép vào báo cáo PowerPoint.'
            : 'Đã tải báo cáo.'),
      )
    } catch (e) {
      if(activeRef.current)say(String(e))
    } finally {
      if(activeRef.current)lock(false)
    }
  }
  return (
    <details open>
      <summary>{t.name}</summary>
      <fieldset disabled={busy} onChange={clearResult}>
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
        <button type="button" onClick={read}>
          Kiểm tra và tải số liệu
        </button>
      </fieldset>
      <p role="status">{msg}</p>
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
          {record.blocks.length > 0 && (
            <details open>
              <summary>Dữ liệu giao ban và PowerPoint</summary>
              {record.blocks.map((b, i) => (
                <article key={i}>
                  <b>{b.title}</b>
                  <ReportLayout b={b} t={t} always={data.summaryCharts} />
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

export {reportDocument} from '../lib/report-document'

function ReportLayout({ b, t, always=false }: { b: Block; t: Template; always?: boolean }) {
  const rgb = [1, 3, 5].map(
    (i) => Number.parseInt(t.accent.slice(i, i + 2), 16) / 255,
  )
  const [r, g, blue] = rgb.map((v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  )
  const ink = 0.2126 * r + 0.7152 * g + 0.0722 * blue > 0.179 ? '#000' : '#fff'
  const chart = b.chart && (always || t.placement !== 'hidden') && (
    <Trend b={b} color={t.accent} />
  )
  return (
    <>
      {(always||t.placement === 'before') && chart}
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
      {!always&&t.placement !== 'before' && chart}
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
      style={{ maxWidth: 960, width: '100%' }}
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
