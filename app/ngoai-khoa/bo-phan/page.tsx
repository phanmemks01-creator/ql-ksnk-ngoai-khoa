import { redirect } from 'next/navigation'
import { hasSession } from '../../../lib/auth'
import { DepartmentSettings } from '../../PasswordSettings'

export default async function Departments() {
  if (!(await hasSession())) redirect('/ngoai-khoa')
  return <main className="department-page" style={{ maxWidth: 1150, margin: 'auto', padding: '24px 16px' }}>
    <nav aria-label="Quay lại"><a href="/ngoai-khoa">← Tổng quan công việc</a></nav>
    <section className="content-shell" style={{ marginTop: 20 }}>
      <DepartmentSettings />
    </section>
  </main>
}
