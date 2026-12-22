'use client'
import { useState } from 'react'
import { source, template, validate, type Config } from '../lib/dynamic'

export function ScriptEditor({
  config,
  save,
  busy,
  mark,
}: {
  config: Config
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
  function changed() {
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
    <fieldset disabled={busy} className="simple-program" onChange={changed}>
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
      <div className="program-footer">
        <label>
          <input
            type="checkbox"
            checked={ppt}
            onChange={(e) => setPpt(e.target.checked)}
          />
          Ghép vào báo cáo PowerPoint
        </label>
        <button type="button" disabled={busy} onClick={submit}>
          Lưu và áp dụng
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}
