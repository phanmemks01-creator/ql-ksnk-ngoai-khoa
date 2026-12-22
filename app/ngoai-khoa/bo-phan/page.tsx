import { redirect } from 'next/navigation'
import UtilityShell from '../../components/UtilityShell'
import { actor } from '../../../lib/auth'
import { DynamicSettings } from '../../DynamicReports'
import { DepartmentSettings } from '../../PasswordSettings'

export default async function Departments({
  searchParams,
}: {
  searchParams: Promise<{ report?: string }>
}) {
  const { report } = await searchParams
  const user = await actor()
  if (!user?.admin) redirect('/ngoai-khoa')
  return (
    <UtilityShell
      section="departments"
      name={user.name || user.username}
      manager
      admin
    >
      <main
        className="department-page"
        style={{ maxWidth: 1150, margin: 'auto', padding: '24px 16px' }}
      >
        <section className="content-shell" style={{ marginTop: 20 }}>
          {typeof report === 'string' && report ? (
            <DynamicSettings key={report} initialDept={report} />
          ) : (
            <DepartmentSettings />
          )}
        </section>
      </main>
    </UtilityShell>
  )
}
