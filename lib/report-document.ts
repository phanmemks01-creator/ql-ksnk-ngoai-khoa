import type {Packet} from './team-script'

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
    '<script>window.KSNK={load:(from,to)=>parent.postMessage({type:"ksnk:report-period",from,to},"*")};window.REPORT_DATA=' +
    json +
    '</script>' +
    html.replace(/<\?!=?\s*json\s*\?>|<\?=\s*json\s*\?>/g, () => json)
  )
}

