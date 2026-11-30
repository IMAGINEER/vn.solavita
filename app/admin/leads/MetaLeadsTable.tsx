'use client'

import { useState } from 'react'
import { Loader2, RotateCw } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'

export interface MetaLead {
  id: string
  meta_lead_id: string | null
  full_name: string | null
  email: string | null
  phone: string | null
  city: string | null
  status: string
  last_event_name: string | null
  last_sent_at: string | null
  last_error: string | null
  is_test: boolean
  created_at: string
  updated_at: string
}

// CRM stages, mirrored by META_EVENT_BY_STATUS in lib/meta/capi.ts.
// The Chinese labels are the admin's vocabulary; the event names are
// what Meta receives.
const STATUS_OPTIONS = [
  { value: 'new', label: '新线索', event: 'Lead' },
  { value: 'contacted', label: '已联系', event: 'Contact' },
  { value: 'qualified', label: '已合格', event: 'Qualified' },
] as const

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function eventLabelFor(status: string): string {
  return STATUS_OPTIONS.find((o) => o.value === status)?.event ?? status
}

interface SendState {
  busy: boolean
  message: string | null
  error: boolean
}

export function MetaLeadsTable({ leads }: { leads: MetaLead[] }) {
  const [rows, setRows] = useState<MetaLead[]>(leads)
  const [sends, setSends] = useState<Record<string, SendState>>({})

  const setSend = (id: string, next: SendState) =>
    setSends((prev) => ({ ...prev, [id]: next }))

  /**
   * Save a CRM stage and push it to Meta.
   *
   * The status is saved even when the Meta call fails (no token yet,
   * network, rejection) — the row shows the stage immediately and the
   * sync cell carries the error, so the operator can retry with the
   * ↻ button once the token is in place.
   */
  const markStatus = async (lead: MetaLead, status: string) => {
    setSend(lead.id, { busy: true, message: null, error: false })
    try {
      const res = await fetch(`/api/admin/meta-leads/${lead.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean
        status?: string
        eventName?: string
        sent?: boolean
        skipped?: boolean
        error?: string | null
        lastSentAt?: string | null
        dryRun?: boolean
      }
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Update failed')
      }

      setRows((prev) =>
        prev.map((r) =>
          r.id === lead.id
            ? {
                ...r,
                status: json.status ?? status,
                last_event_name: json.eventName ?? r.last_event_name,
                last_sent_at: json.lastSentAt ?? r.last_sent_at,
                last_error: json.error ?? null,
              }
            : r,
        ),
      )
      setSend(lead.id, {
        busy: false,
        error: !json.sent,
        message: json.sent
          ? '已同步到 Meta'
          : json.error || '状态已保存，Meta 未发送',
      })
    } catch (err) {
      setSend(lead.id, {
        busy: false,
        error: true,
        message: err instanceof Error ? err.message : '更新失败',
      })
    }
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-uk-line bg-white p-12 text-center text-uk-slate text-sm">
        暂无 Meta 线索。执行迁移 20261117000000_vn_meta_leads.sql
        后会显示一条测试种子数据。
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-uk-line bg-white overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>时间</TableHead>
            <TableHead>姓名</TableHead>
            <TableHead>邮箱</TableHead>
            <TableHead>电话</TableHead>
            <TableHead>Meta Lead ID</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>Meta 同步</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((l) => {
            const send = sends[l.id]
            return (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span>{formatDateTime(l.updated_at)}</span>
                    {l.is_test && (
                      <Badge variant="muted" title="种子 / 测试数据">
                        测试
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="font-cw-bold">
                  {l.full_name || '-'}
                  {l.city && (
                    <span className="ml-1.5 text-xs font-normal text-uk-slate">
                      {l.city}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  {l.email ? (
                    <a
                      href={`mailto:${l.email}`}
                      className="text-uk-teal-dark hover:underline"
                    >
                      {l.email}
                    </a>
                  ) : (
                    '-'
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {l.phone || '-'}
                </TableCell>
                <TableCell className="whitespace-nowrap font-mono text-xs">
                  {l.meta_lead_id || '-'}
                </TableCell>
                <TableCell>
                  <select
                    value={l.status}
                    disabled={send?.busy}
                    onChange={(e) => markStatus(l, e.target.value)}
                    className="h-8 rounded-md border border-uk-line bg-white px-2 text-xs text-uk-navy focus:outline-none focus:border-uk-teal disabled:opacity-50"
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </TableCell>
                <TableCell className="max-w-[18rem]">
                  <div className="flex items-start gap-1.5">
                    <div className="min-w-0 text-xs leading-tight">
                      {send?.message ? (
                        <span
                          className={
                            send.error ? 'text-red-600' : 'text-emerald-700'
                          }
                        >
                          {send.message}
                        </span>
                      ) : l.last_error ? (
                        <span className="text-red-600" title={l.last_error}>
                          未发送 · {l.last_error}
                        </span>
                      ) : l.last_sent_at ? (
                        <span className="text-uk-slate">
                          已发送 · {l.last_event_name || eventLabelFor(l.status)}
                          <span className="ml-1 text-uk-slate/70">
                            {formatDateTime(l.last_sent_at)}
                          </span>
                        </span>
                      ) : (
                        <span className="text-uk-slate">未发送</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => markStatus(l, l.status)}
                      disabled={send?.busy}
                      title="按当前状态重新发送 Meta 事件"
                      aria-label="重新发送 Meta 事件"
                      className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-uk-slate hover:bg-uk-teal-soft hover:text-uk-teal-dark disabled:opacity-50"
                    >
                      {send?.busy ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <RotateCw className="size-3.5" />
                      )}
                    </button>
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}