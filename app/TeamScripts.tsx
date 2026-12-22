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
  const sheet = t.scriptSheet || source?.sheet || ''
  const remote = !!(t.url || (!t.scriptSheet && source?.url))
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
        <strong>Tập lệnh · {team}</strong> ·{' '}
        {source?.name || 'Chọn nguồn cho mẫu này'}
      </p>
      <label>
        Đường dẫn Web App /exec
        <input
          type="url"
          value={t.url}
          placeholder={source?.url || 'Để trống nếu dùng Code.gs và Index.html'}
          onChange={(e) => update({ url: e.target.value.trim() })}
        />
      </label>
      {remote && (
        <p>
          Đang dùng Web App của Google. Chỉ cần đường dẫn /exec. Mẫu sẽ nhận
          from, to và team. Không cần nhập hai tệp bên dưới.
        </p>
      )}
      <details open={!remote}>
        <summary>Google Sheets + Code.gs + Index.html</summary>
        <p>
          Để trống URL /exec để chạy mẫu trực tiếp. Dùng liên kết của tab có gid
          và tài khoản đã được cấp quyền đọc. Không dán mật khẩu hoặc khóa.
        </p>
        <label>
          Đường dẫn Google Sheets của mẫu
          <input
            type="url"
            value={t.scriptSheet || ''}
            placeholder={
              source?.sheet ||
              'https://docs.google.com/spreadsheets/d/…/edit#gid=…'
            }
            onChange={(e) => update({ scriptSheet: e.target.value.trim() })}
          />
        </label>
        {!t.scriptSheet && source?.sheet && (
          <small>Đang dùng bảng tính của nguồn đã chọn.</small>
        )}
        {sheetId && embedded && embedded !== sheetId && (
          <p role="alert">
            ID_BANG khác bảng tính đang chọn. Hãy sửa trước khi chạy.
          </p>
        )}
        <p>
          Code.gs cần hàm phanTich(from,to) trả về các bảng. Hỗ trợ đọc một tab
          theo tên, lấy vùng số dòng/cột và giá trị đã định dạng. Index.html
          nhận dữ liệu qua <code>{'<?= json ?>'}</code> hoặc window.REPORT_DATA.
          Nếu chỉ hiển thị HTML, trả về <code>{'{data: ...}'}</code> và đọc
          window.REPORT_DATA.data. Chỉ dùng CSS và JavaScript trong tệp. Các
          dịch vụ Google khác cần Web App.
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
      </details>
      <p role="status">{msg}</p>
      <p>
        {t.enabled
          ? 'Mẫu sẽ xuất hiện trong báo cáo tổ sau khi lưu.'
          : 'Mẫu đang tắt. Chọn “Bật trong báo cáo tổ” rồi lưu để sử dụng.'}
      </p>
    </div>
  )
}
