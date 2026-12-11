'use client'

import { useState } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import {
  House,
  Triangle,
  Users,
  Zap,
  Plug,
  Building2,
} from 'lucide-react'

export interface ConsultationLead {
  id: string
  salutation: string | null
  first_name: string | null
  last_name: string | null
  email: string
  phone: string | null
  street: string | null
  house_number: string | null
  postal_code: string | null
  city: string | null
  region: string | null
  house_type: string | null
  roof_type: string | null
  household_size: string | null
  electricity_usage: string | null
  devices: string | null
  /**
   * Business (C&I) profile attached from the business-solar assessment
   * or the savings estimator — free text. NULL for home leads.
   */
  business_profile: string | null
  plan_token: string | null
  country: string | null
  /** Follow-up state. `new` is the DB default. */
  status?: string | null
  /**
   * Where the row came from. `meta_instant_form` marks the customer
   * lead-gen branch; website form rows leave it NULL.
   */
  source?: string | null
  /** Raw attribution JSON, including the Meta form / campaign ids. */
  attribution?: unknown
  created_at: string
  updated_at: string
  plan_sent_at: string | null
  plan_provider_id: string | null
  plan_first_opened_at: string | null
  plan_last_opened_at: string | null
  plan_confirmed_at: string | null
}

const STATUS_OPTIONS = [
  { value: 'new', label: '未联系' },
  { value: 'contacted', label: '已联系' },
  { value: 'quoted', label: '已报价' },
  { value: 'won', label: '已成交' },
  { value: 'lost', label: '已流失' },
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

function wasResubmitted(l: ConsultationLead): boolean {
  return l.updated_at > l.created_at
}

/** Campaign / sub-track label written by the Meta ingestion route. */
function metaCampaignLabel(l: ConsultationLead): string | null {
  if (!l.attribution || typeof l.attribution !== 'object') return null
  const meta = (l.attribution as { meta?: { campaign_label?: unknown } }).meta
  return typeof meta?.campaign_label === 'string'
    ? meta.campaign_label
    : null
}

/** Meta's placeholder address for phone-only leads. */
function isInvalidEmail(email: string): boolean {
  return email.toLowerCase().endsWith('@meta.invalid')
}

/** Original form answers, exactly as Meta named the questions. */
function metaRawEntries(
  l: ConsultationLead,
): Array<{ key: string; value: string }> {
  if (!l.attribution || typeof l.attribution !== 'object') return []
  const meta = (l.attribution as { meta?: { raw?: unknown } }).meta
  if (!meta?.raw || typeof meta.raw !== 'object') return []

  return Object.entries(meta.raw as Record<string, unknown>)
    .filter(([key]) => key !== 'inbox_url')
    .map(([key, value]) => ({
      key,
      value: Array.isArray(value) ? value.join(', ') : String(value ?? ''),
    }))
    .filter((entry) => entry.value.trim() !== '')
}

// Website-form details, used when there is no Meta raw payload.
const HOME_DETAIL_ITEMS: ReadonlyArray<{
  key: keyof ConsultationLead
  icon: typeof House
  label: string
}> = [
  { key: 'house_type', icon: House, label: '房屋类型' },
  { key: 'roof_type', icon: Triangle, label: '屋顶' },
  { key: 'household_size', icon: Users, label: '人数' },
  { key: 'electricity_usage', icon: Zap, label: '用电量' },
  { key: 'devices', icon: Plug, label: '设备' },
]

function HomeDetailsCell({ lead }: { lead: ConsultationLead }) {
  const present = HOME_DETAIL_ITEMS.filter((item) => lead[item.key])
  if (present.length === 0 && !lead.business_profile) {
    return <span className="text-uk-slate">-</span>
  }
  return (
    <ul className="space-y-1">
      {present.map(({ key, icon: Icon, label }) => (
        <li key={key} className="flex items-center gap-2 text-sm leading-tight">
          <span title={label} className="inline-flex shrink-0 cursor-default">
            <Icon
              className="size-3.5 shrink-0 text-uk-slate"
              strokeWidth={1.75}
              aria-hidden
            />
          </span>
          <span className="text-uk-navy">{lead[key] as string}</span>
        </li>
      ))}
      {lead.business_profile && (
        <li className="flex items-start gap-2 text-sm leading-tight">
          <span
            title="企业档案"
            className="mt-0.5 inline-flex shrink-0 cursor-default"
          >
            <Building2
              className="size-3.5 shrink-0 text-uk-slate"
              strokeWidth={1.75}
              aria-hidden
            />
          </span>
          <span className="break-words text-uk-navy">
            {lead.business_profile}
          </span>
        </li>
      )}
    </ul>
  )
}

/**
 * Customer leads from a Meta Instant Form show the original question
 * keys and answers (the sheet's real headers), not our normalised IDs.
 * Website leads keep the familiar house-detail icons.
 */
function DetailsCell({ lead }: { lead: ConsultationLead }) {
  const raw = metaRawEntries(lead)

  if (lead.source !== 'meta_instant_form' || raw.length === 0) {
    return <HomeDetailsCell lead={lead} />
  }

  const preview = raw.slice(0, 4)

  return (
    <div className="max-w-[24rem] space-y-1 text-xs leading-tight">
      {preview.map((entry) => (
        <div key={entry.key} className="flex gap-1.5">
          <span className="shrink-0 text-uk-slate">{entry.key}:</span>
          <span className="break-words text-uk-navy">{entry.value}</span>
        </div>
      ))}
      {raw.length > preview.length && (
        <details className="pt-0.5">
          <summary className="cursor-pointer font-cw-bold text-uk-teal-dark">
            展开全部（{raw.length}）
          </summary>
          <div className="mt-1 space-y-1">
            {raw.slice(preview.length).map((entry) => (
              <div key={entry.key} className="flex gap-1.5">
                <span className="shrink-0 text-uk-slate">{entry.key}:</span>
                <span className="break-words text-uk-navy">{entry.value}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

export function LeadsTable({ leads }: { leads: ConsultationLead[] }) {
  const [rows, setRows] = useState(leads)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)

  const setStatus = async (id: string, status: string) => {
    setSavingId(id)
    setFailedId(null)
    try {
      const res = await fetch(`/api/admin/leads/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean
        status?: string
      }
      if (!res.ok || !json.success) throw new Error('Update failed')
      setRows((prev) =>
        prev.map((row) =>
          row.id === id ? { ...row, status: json.status ?? status } : row,
        ),
      )
    } catch {
      setFailedId(id)
    } finally {
      setSavingId(null)
    }
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-uk-line bg-white p-12 text-center text-sm text-uk-slate">
        暂无潜在客户。
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-uk-line bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>时间</TableHead>
            <TableHead>姓名</TableHead>
            <TableHead>邮箱</TableHead>
            <TableHead>电话</TableHead>
            <TableHead>城市</TableHead>
            <TableHead>详情</TableHead>
            <TableHead>状态</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((l) => {
            const name = [l.salutation, l.first_name, l.last_name]
              .filter(Boolean)
              .join(' ')
            const status = l.status || 'new'
            const busy = savingId === l.id
            const invalidEmail = isInvalidEmail(l.email)
            return (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span>{formatDateTime(l.updated_at)}</span>
                    {wasResubmitted(l) && (
                      <Badge
                        variant="muted"
                        title="重新提交（updated_at > created_at）"
                      >
                        U
                      </Badge>
                    )}
                    {l.source === 'meta_instant_form' && (
                      <Badge
                        variant="outline"
                        title={metaCampaignLabel(l) ?? 'Meta Instant Form'}
                      >
                        Meta
                        {metaCampaignLabel(l)
                          ? ` · ${metaCampaignLabel(l)!.slice(0, 14)}`
                          : ''}
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>{name || '-'}</TableCell>
                <TableCell>
                  {invalidEmail ? (
                    <span className="text-uk-slate">-</span>
                  ) : (
                    <a
                      href={`mailto:${l.email}`}
                      className="text-uk-teal-dark hover:underline"
                    >
                      {l.email}
                    </a>
                  )}
                </TableCell>
                <TableCell>{l.phone || '-'}</TableCell>
                <TableCell title={l.city || l.region || undefined}>
                  {l.city || l.region || '-'}
                </TableCell>
                <TableCell>
                  <DetailsCell lead={l} />
                </TableCell>
                <TableCell>
                  <select
                    value={status}
                    disabled={busy}
                    onChange={(e) => setStatus(l.id, e.target.value)}
                    className="h-8 rounded-md border border-uk-line bg-white px-2 text-xs text-uk-navy focus:border-uk-teal focus:outline-none disabled:opacity-50"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {failedId === l.id && (
                    <p className="mt-1 text-[10px] text-red-600">更新失败</p>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}