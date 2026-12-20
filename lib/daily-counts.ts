import { isoDate } from './source-metrics'
import { previousPeriod } from './team-script'

export type Counts = Record<string, number>
export function dailyCounts(rows: string[][], column: string) {
  const name = column.trim().toLowerCase()
  const names = (rows[0] || []).map((v) => v.trim().toLowerCase())
  const i = names.indexOf(name)
  if (!name || i < 0 || names.lastIndexOf(name) !== i)
    throw Error('Thiếu hoặc trùng cột ngày.')
  const counts: Counts = {}
  for (const row of rows.slice(1)) {
    const value = row[i]?.trim()
    if (!value) continue
    const day = isoDate(value)
    counts[day] = (counts[day] || 0) + 1
  }
  return counts
}
export function countPeriods(counts: Counts, from: string, to: string) {
  const p = previousPeriod(from, to)
  function total(a: string, b: string) {
    let sum = 0
    for (const [day, n] of Object.entries(counts))
      if (day >= a && day <= b) sum += n
    return sum || null
  }
  return { x: total(from, to), prior: total(p.from, p.to) }
}
