'use client'

import { useState } from 'react'

/**
 * Status-change dialog shared by /admin/leads and /admin/partners.
 *
 * One free-text field stores both the communication record and the
 * note, matching how the sales team actually writes follow-ups. The
 * value is appended to `follow_up_log` and mirrored into
 * `follow_up_note` by the PATCH endpoint.
 */
export default function FollowUpModal({
  title,
  statusLabel,
  busy = false,
  error,
  onCancel,
  onSave,
}: {
  title: string
  statusLabel: string
  busy?: boolean
  error?: string | null
  onCancel: () => void
  onSave: (note: string) => void
}) {
  const [note, setNote] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  function submit() {
    const value = note.trim()
    if (!value) {
      setLocalError('请填写沟通记录 / 备注。')
      return
    }
    setLocalError(null)
    onSave(value)
  }

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="更新线索状态"
        className="w-full max-w-lg rounded-2xl border border-uk-line bg-white p-6 shadow-2xl"
      >
        <h2 className="text-lg font-cw-bold text-uk-navy">
          更新状态：{statusLabel}
        </h2>
        <p className="mt-1 text-xs text-uk-slate">{title}</p>

        <label className="mt-4 block text-xs font-cw-bold text-uk-slate">
          沟通记录 / 备注
        </label>
        <textarea
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            if (localError) setLocalError(null)
          }}
          rows={5}
          autoFocus
          placeholder="例如：已电话联系，客户要求下周上门勘查；关注 10 kWp 三相方案。"
          className="mt-1.5 w-full resize-y rounded-xl border border-uk-line px-3 py-2 text-sm text-uk-navy focus:border-uk-teal focus:outline-none focus:ring-2 focus:ring-uk-teal/20"
        />

        {(localError || error) && (
          <p className="mt-2 text-xs text-red-600">{localError || error}</p>
        )}

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-full border border-uk-line px-4 py-2 text-sm font-cw-bold text-uk-slate hover:bg-uk-teal-soft disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="rounded-full bg-uk-teal px-4 py-2 text-sm font-cw-bold text-white hover:bg-uk-teal-dark disabled:opacity-50"
          >
            {busy ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  )
}