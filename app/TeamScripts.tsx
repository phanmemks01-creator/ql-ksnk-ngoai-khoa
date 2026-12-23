'use client'
import { useState, useRef } from 'react'
import { source, template, validate, type Config } from '../lib/dynamic'

export function ScriptEditor({
  config,
  dept,
  save,
  busy,
  mark,
}: {
  config: Config
  dept?: string
  save: (next: Config) => Promise<void>
  busy: boolean
  mark: () => void
}) {
  const isProgram = (t: typeof template) =>
    t.script ||
    config.sources.some((s) => s.id === t.source && s.kind === 'web')
  const current =
    config.templates.find((t) => t.enabled && isProgram(t)) ||
    config.templates.find(isProgram)
  const base = config.sources.find((s) => s.id === current?.source)
  const initialURL =
    current?.url || (current?.scriptSheet ? '' : base?.url) || ''
  const [remote, select] = useState(!!initialURL)
  const [url, setURL] = useState(initialURL)
  const [sheet, setSheet] = useState(current?.scriptSheet || base?.sheet || '')
  const [code, setCode] = useState(current?.code || '')
  const [html, setHtml] = useState(current?.html || '')
  const [ppt, setPpt] = useState(current?.includePpt === true)
  const [error, fail] = useState('')
  const [trial, setTrial] = useState<{packet: any; html: string; tab: string; rows: number}>()
  const [testing, setTesting] = useState(false)
  const [visible, setVisible] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  async function runTrial() {
    setTesting(true); fail(''); setTrial(undefined); setVisible(false)
    try {
      const res = await fetch('/api/report/dynamic?' + new URLSearchParams({dept: dept || '', edit:'1', preview:'1'}), {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sheet,code,html,ppt})})
      const data = await res.json()
      if (!res.ok) throw Error(data.error || 'Chạy thử thất bại.')
      setTrial(data); setVisible(true)
    } catch(e) { fail(e instanceof Error ? e.message : String(e)) }
    finally { setTesting(false) }
  }
  function changed() {
    setTrial(undefined); setVisible(false)
    mark()
    fail('')
  }
  async function submit() {
    fail('')
    try {
      if (
        remote &&
        !/^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+\/s|macros\/s)\/[\w-]{12,}\/exec$/.test(
          url.trim(),
        )
      )
        throw Error('Dán đường dẫn Google Apps Script kết thúc bằng /exec.')
      if (!remote) {
        if (dept && !trial) throw Error('Chạy thử thành công trước khi lưu và áp dụng.')
        if (
          !/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]{20,}/.test(
            sheet.trim(),
          )
        )
          throw Error('Dán đường dẫn Google Sheets của tab báo cáo.')
        if (!code.trim() || !html.trim())
          throw Error('Nhập đủ Code.gs và Index.html.')
        const embedded = code.match(
          /const\s+ID_BANG\s*=\s*['"]([\w-]+)['"]/,
        )?.[1]
        if (embedded && embedded !== sheet.trim().split('/')[5])
          throw Error('ID_BANG trong Code.gs khác đường dẫn Google Sheets.')
      }
      const src = base || {
        ...source,
        id: crypto.randomUUID(),
        name: 'Báo cáo',
        kind: 'web' as const,
      }
      const next = {
        ...(current || template),
        id: current?.id || crypto.randomUUID(),
        name: current?.name || 'Báo cáo bộ phận',
        script: true,
        source: src.id,
        enabled: true,
        includePpt: ppt,
        url: remote ? url.trim() : '',
        scriptSheet: remote ? current?.scriptSheet : sheet.trim(),
        code: remote ? current?.code || '' : code,
        html: remote ? current?.html || '' : html,
      }
      const result = {
        sources: base ? config.sources : [...config.sources, src],
        templates: [
          next,
          ...config.templates
            .filter((t) => t !== current)
            .map((t) => ({ ...t, enabled: false })),
        ],
      }
      validate(result)
      await save(result)
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e))
    }
  }
  return (
    <fieldset disabled={busy || testing} className="simple-program" onChange={changed}>
      <div className="program-choice">
        <button
          type="button"
          aria-pressed={!remote}
          onClick={() => {
            select(false)
            changed()
          }}
        >
          Google Sheets + Code + HTML
        </button>
        <button
          type="button"
          aria-pressed={remote}
          onClick={() => {
            select(true)
            changed()
          }}
        >
          Apps Script
        </button>
      </div>
      {remote ? (
        <label>
          Đường dẫn Apps Script
          <input
            type="url"
            value={url}
            onChange={(e) => setURL(e.target.value)}
            placeholder="https://script.google.com/macros/s/…/exec"
          />
        </label>
      ) : (
        <>
          <label>
            Đường dẫn Google Sheets
            <input
              type="url"
              value={sheet}
              onChange={(e) => setSheet(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/…/edit#gid=…"
            />
          </label>
          <label>
            Code.gs
            <textarea
              rows={9}
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="function phanTich(from, to) { … }"
            />
          </label>
          <label>
            Index.html
            <textarea
              rows={9}
              spellCheck={false}
              value={html}
              onChange={(e) => setHtml(e.target.value)}
              placeholder="<!doctype html>"
            />
          </label>
        </>
      )}
      {!remote && dept && <section>
        <button type="button" onClick={runTrial}>{testing ? 'Đang chạy thử…' : 'Chạy thử'}</button>
        <button type="button" disabled={!trial} onClick={() => setVisible(v => !v)}>{visible ? 'Ẩn xem trước' : 'Xem trước'}</button>
        {trial && <p role="status">Code.gs chạy thành công · Tab: {trial.tab} · {trial.rows} dòng. Kiểm tra giao diện HTML bên dưới.</p>}
        {trial && visible && <iframe ref={frame} title="Xem trước báo cáo" sandbox="allow-scripts" referrerPolicy="no-referrer" style={{width:'100%',minHeight:500,border:'1px solid #ddd'}} srcDoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; form-action \'none\'; base-uri \'none\'"><script>window.REPORT_DATA='+JSON.stringify(trial.packet).replace(/</g,'\\u003c')+';window.KSNK={load:function(){}};</script>'+trial.html}/>}
      </section>}
      <div className="program-footer">
        <label>
          <input
            type="checkbox"
            checked={ppt}
            onChange={(e) => setPpt(e.target.checked)}
          />
          Ghép vào báo cáo PowerPoint
        </label>
        <button type="button" disabled={busy || testing || (!!dept && !remote && !trial)} onClick={submit}>
          Lưu và áp dụng
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}
