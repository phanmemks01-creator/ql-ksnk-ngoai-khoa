/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/components/**/*.{ts,tsx}', './app/{BriefingExport,ScreenReportExport,LegacyDashboard}.tsx'],
  corePlugins: { preflight: false },
  theme: { extend: { colors: { primary: '#087c78', ink: '#142b46', muted: '#60738a', line: '#dee6ee' } } }
}
