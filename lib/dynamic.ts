import { previousPeriod, validPackage, type Block } from './team-script'
import { activeDepartment } from './department-catalog'
export type Source = {
  id: string
  name: string
  kind: 'sheet' | 'manual' | 'db' | 'web'
  sheet: string
  tab: string
  date: string
  url: string
}
export type Template = {
  id: string
  name: string
  source: string
  enabled: boolean
  includePpt?: boolean
  scriptSheet?: string
  script: boolean
  legacy: string
  url: string
  code: string
  html: string
  metric: 'count' | 'sum' | 'distinct' | 'ratio' | 'done' | 'pass'
  column: string
  denominator: string
  unit: string
  target: number
  cycle: string
  formula: string
  weight: number
  bonus: number
  quality: boolean
  analysis: string
  action: string
  dates: boolean
  showGoal: boolean
  showRate: boolean
  showDelta: boolean
  placement: 'before' | 'after' | 'hidden'
  accent: string
  chart: 'bar' | 'line'
}
export type Config = { sources: Source[]; templates: Template[] }
export const source: Source = {
  id: '',
  name: '',
  kind: 'manual',
  sheet: '',
  tab: '',
  date: 'Ngày',
  url: '',
}
export const template: Template = {
  id: '',
  name: '',
  source: '',
  enabled: false,
  script: false,
  legacy: '',
  url: '',
  code: '',
  html: '',
  metric: 'count',
  column: '',
  denominator: '',
  unit: 'lượt',
  target: 0,
  cycle: 'day',
  formula: 'x',
  weight: 1,
  bonus: 0,
  quality: false,
  analysis: '',
  action: '',
  dates: true,
  showGoal: true,
  showRate: true,
  showDelta: false,
  placement: 'after',
  accent: '#135CA0',
  chart: 'line',
}
export const cycles: Record<string, string> = {
  day: 'Ngày',
  week: 'Tuần',
  month: 'Tháng',
  quarter: 'Quý',
  year: 'Năm',
}
export function hydrate(c: Config): Config {
  const sources = c.sources.map((s) => ({ ...source, ...s }))
  const templates = c.templates.map((t) => ({ ...template, ...t }))
  // Older blank drafts had no linked source. Give each its own editable Web App.
  for (const t of templates) {
    if (t.id === 'initial' && t.legacy && t.script && !t.source) {
      let id = 'script-initial'
      while (sources.some((s) => s.id === id)) id += '-1'
      sources.push({ ...source, id, kind: 'web', name: 'Apps Script của tổ' })
      t.source = id
    }
  }
  return { sources, templates }
}
export function directory(
  rows: { legacy_id: string; data: Record<string, string> }[],
) {
  return rows
    .filter((r) => activeDepartment(r.data['Trạng thái']))
    .map((r) => ({
      id: r.data['Mã bộ phận'] || r.legacy_id,
      name: r.data['Tên bộ phận'] || r.data['Tên'] || r.data['Bộ phận'],
    }))
    .filter((d) => d.id && d.name)
}
export function calculate(expr: string, x: number, y: number) {
  const s = expr.replace(/\s/g, '')
  if (!s.length || s.length > 120) throw Error('Công thức cần 1–120 ký tự.')
  let i = 0
  function atom(): number {
    const c = s[i++]
    if (c === '(') {
      const a = sum()
      if (s[i++] !== ')') throw Error('Thiếu dấu ngoặc.')
      return a
    }
    if (c === '-') return -atom()
    if (c === 'x') return x
    if (c === 'y') return y
    const m = s.slice(i - 1).match(/^\d+(?:\.\d+)?/)
    if (!m) throw Error('Chỉ dùng x, y, số, ngoặc và + − * /.')
    i += m[0].length - 1
    return Number(m[0])
  }
  function mul() {
    let a = atom()
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++],
        b = atom()
      a = op === '*' ? a * b : a / b
    }
    return a
  }
  function sum() {
    let a = mul()
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++],
        b = mul()
      a = op === '+' ? a + b : a - b
    }
    return a
  }
  const value = sum()
  if (i !== s.length || !Number.isFinite(value))
    throw Error('Công thức sai hoặc mẫu số bằng 0.')
  return value
}
export function programSource(t: Template, s: Source): Source {
  return t.scriptSheet ? { ...s, sheet: t.scriptSheet, tab: '', url: '' } : s
}
export function directScript(t: Template, s?: Source) {
  return !!(
    s &&
    (t.script || s.kind === 'web') &&
    !(t.url || (t.scriptSheet ? '' : s.url)) &&
    (t.scriptSheet || s.sheet) &&
    t.code.trim()
  )
}
export function validate(c: Config) {
  for (const rows of [c.sources, c.templates]) {
    const ids = new Set<string>()
    for (const r of rows) {
      if (
        !/^[\w-]{1,80}$/.test(r.id) ||
        ids.has(r.id) ||
        !r.name.trim() ||
        r.name.length > 100
      )
        throw Error('Thiếu tên hoặc mã bị trùng.')
      ids.add(r.id)
    }
  }
  for (const s of c.sources) {
    if (
      !['sheet', 'manual', 'db', 'web'].includes(s.kind) ||
      !validPackage({ ...s, code: '', html: '', enabled: false }) ||
      (s.kind === 'sheet' && (!s.sheet || !s.tab.trim() || !s.date.trim()))
    )
      throw Error('Kiểm tra nguồn, tab và cột ngày.')
  }
  for (const t of c.templates) {
    if (
      ![t.dates, t.showGoal, t.showRate, t.showDelta].every(
        (v) => v === undefined || typeof v === 'boolean',
      ) ||
      !['before', 'after', 'hidden'].includes(t.placement ?? 'after') ||
      !/^#[0-9a-f]{6}$/i.test(t.accent ?? '#135CA0')
    )
      throw Error('Kiểm tra màu và bố cục mẫu báo cáo.')
    const s = c.sources.find((s) => s.id === t.source)
    if (
      ![t.target, t.weight, t.bonus].every(
        (n) => Number.isFinite(n) && n >= 0,
      ) ||
      !Object.hasOwn(cycles, t.cycle) ||
      !['bar', 'line'].includes(t.chart)
    )
      throw Error('Kiểm tra chỉ tiêu và trọng số.')
    if (
      (t.includePpt !== undefined && typeof t.includePpt !== 'boolean') ||
      typeof t.enabled !== 'boolean' ||
      typeof t.script !== 'boolean' ||
      !validPackage({
        sheet: t.scriptSheet || '',
        url: t.url,
        code: t.code,
        html: t.html,
        enabled: false,
      }) ||
      /-----BEGIN .*PRIVATE KEY|AIza[\w-]{32}|(?:password|api_key|access_token|client_secret)\s*[:=]\s*['"][^'"]+['"]/i.test(
        t.code + t.html,
      )
    )
      throw Error('Kiểm tra URL /exec và loại bỏ thông tin xác thực.')
    if (!t.enabled) continue
    if (!s) throw Error(t.name + ' · Chọn nguồn cho mẫu.')
    const program = programSource(t, s)
    if ((t.script || s.kind === 'web') && !(t.url || program.url)) {
      if (!directScript(t, s))
        throw Error(
          t.name +
            ' · Dán đường dẫn Google Sheets và Code.gs hoặc nhập Web App /exec.',
        )
      if (!/function\s+phanTich\s*\(/.test(t.code))
        throw Error(t.name + ' · Cần hàm phanTich(from,to).')
      if (!program.tab && !/[#?&]gid=\d+/.test(program.sheet))
        throw Error(t.name + ' · Sao chép liên kết của tab có gid.')
    }
    if (
      !t.script &&
      s.kind === 'sheet' &&
      (!['count', 'sum', 'ratio', 'distinct'].includes(t.metric) ||
        (t.metric !== 'count' && !t.column) ||
        (t.metric === 'ratio' && !t.denominator))
    )
      throw Error('Kiểm tra cột tính và mẫu số.')
    if (
      !t.script &&
      s.kind === 'db' &&
      !['count', 'done', 'pass'].includes(t.metric)
    )
      throw Error('Chọn chỉ số công việc hoặc giám sát.')
    calculate(t.formula, 9, 4)
  }
}
export function target(t: Template, from: string, to: string) {
  let n = 0
  for (let d = Date.parse(from); d <= Date.parse(to);) {
    const a = new Date(d),
      y = a.getUTCFullYear(),
      m = a.getUTCMonth()
    const start =
      t.cycle === 'year' ? 0 : t.cycle === 'quarter' ? 3 * Math.floor(m / 3) : m
    const months = t.cycle === 'year' ? 12 : t.cycle === 'quarter' ? 3 : 1
    const end = Date.UTC(y, start + months, 1),
      next = Math.min(Date.parse(to) + 86400000, end)
    const length =
      t.cycle === 'day'
        ? 86400000
        : t.cycle === 'week'
          ? 604800000
          : end - Date.UTC(y, start, 1)
    n += (next - d) / length
    d = next
  }
  return t.target * (t.quality ? 1 : n)
}
export function performance(
  t: Template,
  from: string,
  to: string,
  x: number,
  y: number,
  prior?: number,
): Block {
  const val = calculate(t.formula, x, y),
    goal = target(t, from, to),
    round = (n: number) => Number(n.toFixed(3))
  const ratio = goal ? val / goal : null
  const date = (iso: string) => iso.split('-').reverse().join('/')
  const row = (
    start: string,
    end: string,
    label: string,
    value: number,
    plan: number,
  ) => [
    ...(t.dates ? [date(start), date(end)] : []),
    label,
    round(value),
    ...(t.showGoal ? [plan ? round(plan) : '—'] : []),
    ...(t.showRate ? [plan ? round((value / plan) * 100) : '—'] : []),
    ...(t.showDelta
      ? [label === 'Kỳ này' && prior !== undefined ? round(value - prior) : '—']
      : []),
  ]
  const rows = [row(from, to, 'Kỳ này', val, goal)]
  if (prior !== undefined) {
    const prev = previousPeriod(from, to)
    rows.unshift(
      row(prev.from, prev.to, 'Kỳ trước', prior, target(t, prev.from, prev.to)),
    )
  }
  const note =
    ratio === null
      ? 'Chưa đặt mục tiêu.'
      : 'Mục tiêu ' +
        round(goal) +
        ' ' +
        t.unit +
        '. Đạt ' +
        round(ratio * 100) +
        '%. Điểm quy đổi ' +
        round(Math.min(1, ratio) * t.weight + (ratio > 1 ? t.bonus : 0)) +
        ' (tách khỏi KPI).'
  return {
    title: t.name + ' · ' + (t.quality ? 'Chất lượng' : 'Khối lượng'),
    chart: t.placement === 'hidden' ? undefined : t.chart,
    columns: [
      ...(t.dates ? ['Từ ngày', 'Đến ngày'] : []),
      'Kỳ',
      t.unit || 'Giá trị',
      ...(t.showGoal ? ['Mục tiêu'] : []),
      ...(t.showRate ? ['Đạt (%)'] : []),
      ...(t.showDelta ? ['Chênh lệch'] : []),
    ],
    rows,
    analysis: note + ' ' + t.analysis,
    action:
      t.action ||
      (ratio !== null && ratio < 1
        ? 'Xác minh phần thiếu và đề xuất mốc khắc phục.'
        : 'Đối chiếu kết quả với minh chứng.'),
  }
}
