'use client'
import { useState } from 'react'
import { sample } from '../lib/team-script'
import type { Template, Source } from '../lib/dynamic'

// Edits are part of the parent's single draft and history.
export function ScriptEditor({
  template: t,
  source,
  dept,
  update,
}: {
  template: Template
  source?: Source
  dept: string
  update: (patch: Partial<Template>) => void
}) {
  const [msg, say] = useState('')
  const team = t.legacy || dept
  const sheet = source?.sheet || ''
  const sheetId = sheet.match(/\/d\/([\w-]+)/)?.[1]
  const embedded = t.code.match(/const\s+ID_BANG\s*=\s*['"]([\w-]+)['"]/)?.[1]
  async function copy(text: string, name: string) {
    try {
      await navigator.clipboard.writeText(text)
      say('Đã sao chép ' + name)
    } catch {
      say('Chọn nội dung tệp rồi nhấn Ctrl+C để sao chép.')
    }
  }
  return (
    <div className="script-editor">
      <p>
        <strong>Apps Script · {team}</strong> ·{' '}
        {source?.name || 'Chọn nguồn cho mẫu này'}
      </p>
      {sheet && <p>Google Sheets của nguồn · {sheet}</p>}
      {sheetId && embedded && embedded !== sheetId && (
        <p role="alert">
          ID_BANG trong Code.gs khác bảng tính đang chọn. Hãy kiểm tra mã và
          triển khai lại tại Google.
        </p>
      )}
      <label>
        Web App riêng /exec
        <input
          type="url"
          value={t.url}
          placeholder={
            source?.url || 'https://script.google.com/macros/s/…/exec'
          }
          onChange={(e) => update({ url: e.target.value.trim() })}
        />
      </label>
      <p>
        {t.url
          ? 'Dùng URL riêng của mẫu.'
          : source?.url
            ? 'Đang dùng URL chung của nguồn.'
            : 'Chưa có URL /exec. Có thể lưu bản nháp khi mẫu đang tắt.'}
      </p>
      <button
        type="button"
        disabled={!!(t.code || t.html)}
        onClick={() => {
          try {
            const { code, html } = sample(team, sheet)
            update({ code, html })
            say(
              'Đã tạo mẫu trống. Hoàn thiện hàm phanTich trước khi triển khai.',
            )
          } catch (e) {
            say(String(e))
          }
        }}
      >
        Tạo hai tệp mẫu
      </button>
      {(['code', 'html'] as const).map((k) => {
        const name = k === 'code' ? 'Code.gs' : 'Index.html'
        return (
          <div key={k}>
            <label>
              {name} · {t[k].length} ký tự
              <textarea
                aria-label={name}
                rows={8}
                spellCheck={false}
                value={t[k]}
                onChange={(e) => update({ [k]: e.target.value })}
              />
            </label>
            <button
              type="button"
              disabled={!t[k]}
              onClick={() => copy(t[k], name)}
            >
              Sao chép {name}
            </button>
          </div>
        )
      })}
      <p role="status">{msg}</p>
      <p>
        Lưu phiên bản mới để lưu cả mẫu và hai tệp. Mã chạy tại Google. Khi sửa
        mã, cập nhật Web App tại Google, giới hạn người truy cập và giữ kín
        thông tin xác thực.
      </p>
    </div>
  )
}
