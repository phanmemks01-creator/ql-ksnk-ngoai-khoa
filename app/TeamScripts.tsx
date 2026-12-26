'use client'
import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import {validReportDates,type Packet} from '../lib/team-script'
import {reportDocument} from '../lib/report-document'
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
  const [trial, setTrial] = useState<{packet: Packet & {data?:unknown}; html: string; tab: string; rows: number}>()
  const [testing, setTesting] = useState(false)
  const [visible, setVisible] = useState(false)
  const [frameRevision,setFrameRevision]=useState(0)
  const frame = useRef<HTMLIFrameElement>(null)
  const pending = useRef<AbortController|null>(null)
  const templateId=current?.id
  const runTrial=useCallback(async(period?:{from:string;to:string})=>{
    if(pending.current||busy||remote||!dept)return
    const controller=new AbortController()
    pending.current=controller
    setTesting(true);fail('')
    if(!period){setTrial(undefined);setVisible(false)}
    try {
      const res = await fetch('/api/report/dynamic?' + new URLSearchParams({dept,edit:'1',preview:'1'}), {
        method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:controller.signal,
        body:JSON.stringify({sheet,code,html,ppt,templateId,...period})
      })
      const data = await res.json()
      if(!res.ok)throw Error(data.error||'Chạy thử thất bại.')
      if(!validReportDates(data.packet?.from,data.packet?.to))throw Error('Kỳ trả về của tập lệnh không hợp lệ.')
      if(!controller.signal.aborted){setTrial(data);setVisible(true)}
    } catch(e) {
      if(!controller.signal.aborted){if(period)setFrameRevision(n=>n+1);fail((period?'Không tải được kỳ mới; giữ kết quả thử trước đó. ':'')+(e instanceof Error?e.message:String(e)))}
    } finally {
      if(pending.current===controller){pending.current=null;if(!controller.signal.aborted)setTesting(false)}
    }
  },[dept,remote,busy,sheet,code,html,ppt,templateId])
  useEffect(()=>()=>{pending.current?.abort();pending.current=null},[])
  useEffect(()=>{
    if(!trial||!visible||remote)return
    function receive(e:MessageEvent){
      if(!frame.current||e.source!==frame.current.contentWindow||e.origin!=='null'||e.data?.type!=='ksnk:report-period'||pending.current||busy)return
      const {from,to}=e.data
      if(validReportDates(from,to)&&(from!==trial?.packet.from||to!==trial?.packet.to))void runTrial({from,to})
    }
    window.addEventListener('message',receive)
    return()=>window.removeEventListener('message',receive)
  },[trial,visible,remote,busy,runTrial])
  const frameDocument=useMemo(()=>trial?reportDocument(trial.html,trial.packet):undefined,[trial])
  function changed() {
    pending.current?.abort();pending.current=null;setTesting(false)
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
        <button type="button" onClick={()=>void runTrial()}>{testing ? 'Đang chạy thử…' : 'Chạy thử'}</button>
        <button type="button" disabled={!trial} onClick={() => setVisible(v => !v)}>{visible ? 'Ẩn xem trước' : 'Xem trước'}</button>
        {trial && <p role="status">Code.gs chạy thành công · Tab: {trial.tab} · {trial.rows} dòng · Kỳ đã tải: {trial.packet.from} – {trial.packet.to}. {testing?'Đang tải kỳ mới…':'Có thể đổi ngày trực tiếp trong Xem trước.'}</p>}
        {trial && visible && <iframe key={frameRevision} ref={frame} title="Xem trước báo cáo" sandbox="allow-scripts" referrerPolicy="no-referrer" style={{width:'100%',minHeight:500,border:'1px solid #ddd'}} srcDoc={frameDocument}/>}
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
