// Compatibility for older tabs. The original rows are a read-only archive.
// Only the initial migrated template represents the legacy single-script slot.
import { actor, db } from '../../../../lib/auth'
import {
  featureScope,
  managesDepartment,
} from '../../../../lib/feature-permissions'
import { directory, hydrate, validate } from '../../../../lib/dynamic'
import { keys, validPackage, type Unit } from '../../../../lib/team-script'

const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private,no-store' },
  })
const deny = () =>
  reply({ error: 'Không có quyền truy cập tập lệnh này.' }, 403)
const conflict = () =>
  reply(
    {
      error:
        'Cấu hình đã thay đổi. Giữ lại nội dung đang nhập và mở Cài đặt → Đường link báo cáo ở thẻ mới.',
    },
    409,
  )
async function handle(req: Request) {
  const user = await actor(),
    params = new URL(req.url).searchParams
  const write = req.method === 'POST',
    editing = write || params.get('config') === '1'
  if (
    !user ||
    (editing && !user.admin) ||
    (write && req.headers.get('origin') !== new URL(req.url).origin)
  )
    return deny()
  const b = write ? await req.json().catch(() => null) : null
  const key = (write ? b?.key : params.get('key')) as Unit
  if (!keys.includes(key)) return deny()
  const client = db(),
    versions = () => client.from('nk_report_versions')
  const original = await versions()
    .select('dept')
    .eq('rev', 1)
    .contains('config', { templates: [{ id: 'initial', legacy: key }] })
    .maybeSingle()
  if (original.error) throw Error()
  if (!original.data) return deny()
  const dept = original.data.dept
  const catalog = await client
    .from('nk_legacy_rows')
    .select('legacy_id,data')
    .eq('sheet_name', 'DM_BOPHAN')
    .eq('legacy_id', dept)
  if (catalog.error) throw Error()
  const d = directory(catalog.data || []).find((v) => v.id === dept)
  if (!d) return deny()
  if (!user.admin) {
    const scope = await featureScope(user, 'reports', 'view')
    if (
      scope !== 'hospital' &&
      !(scope === 'team' && managesDepartment(user, d.name))
    )
      return deny()
  }
  const latest = await versions()
    .select('rev,config')
    .eq('dept', dept)
    .order('rev', { ascending: false })
    .limit(1)
    .single()
  if (latest.error || !latest.data) throw Error()
  const { rev } = latest.data,
    config = hydrate(latest.data.config)
  const t = config.templates.find((v) => v.id === 'initial' && v.legacy === key)
  if (!t) return conflict()
  const s = config.sources.find((v) => v.id === t.source)
  const version = dept + '-' + rev
  const url = t.url || s?.url || ''
  const enabled = t.enabled && (t.script || s?.kind === 'web')
  if (!editing) return reply({ url: enabled ? url : '' })
  if (!write)
    return reply({
      version,
      config: {
        enabled,
        url,
        code: t.code,
        html: t.html,
        sheet: s?.sheet || '',
      },
    })
  if (b.version !== version || !s) return conflict()
  if (!validPackage(b.config))
    return reply({ error: 'Kiểm tra URL /exec và hai tệp.' }, 400)
  // An older client cannot safely edit a shared source, or repurpose a non-script template.
  if (b.config.sheet !== s.sheet || (!t.script && s.kind !== 'web'))
    return conflict()
  t.html = b.config.html
  t.code = b.config.code
  t.enabled = b.config.enabled
  if (b.config.url !== url) t.url = b.config.url
  try {
    validate(config)
  } catch {
    return reply({ error: 'Kiểm tra cấu hình trong Đường link báo cáo.' }, 400)
  }
  const result = await versions().insert({
    dept,
    rev: rev + 1,
    author: user.id,
    config,
  })
  return result.error ? conflict() : reply({ version: dept + '-' + (rev + 1) })
}
const run = (req: Request) =>
  handle(req).catch(() =>
    reply({ error: 'Không đọc được phiên bản báo cáo.' }, 503),
  )
export const GET = run
export const POST = run
