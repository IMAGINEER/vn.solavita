'use client'

import { useEffect, useState } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import FollowUpModal from '@/components/admin/FollowUpModal'
import {
  House,
  Triangle,
  Users,
  Zap,
  Plug,
  Building2,
} from 'lucide-react'
import {
  classifySource,
  sanitizeAttribution,
  type LeadAttribution,
  type SourceKind,
} from '@/lib/attribution'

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
  /** Latest communication record / note. */
  follow_up_note?: string | null
  last_follow_up_at?: string | null
  meta_created_at?: string | null
  created_at: string
  updated_at: string
  plan_sent_at: string | null
  plan_provider_id: string | null
  plan_first_opened_at: string | null
  plan_last_opened_at: string | null
  plan_confirmed_at: string | null
  /** Archived timestamp (NULL = active). Separate from follow-up status. */
  archived_at?: string | null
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
    const parts = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Ho_Chi_Minh',
    }).formatToParts(new Date(iso))
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
    return `${get('day')}/${get('month')} ${get('hour')}:${get('minute')}`
  } catch {
    return iso
  }
}

function wasResubmitted(l: ConsultationLead): boolean {
  return l.updated_at > l.created_at
}

/** The `attribution.meta` object (tolerates a JSON string value). */
function readMeta(l: ConsultationLead): Record<string, unknown> | null {
  let value: unknown = l.attribution
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!value || typeof value !== 'object') return null
  const meta = (value as { meta?: unknown }).meta
  return meta && typeof meta === 'object'
    ? (meta as Record<string, unknown>)
    : null
}

/** Campaign / sub-track label written by the Meta ingestion route. */
function metaCampaignLabel(l: ConsultationLead): string | null {
  const meta = readMeta(l)
  return typeof meta?.campaign_label === 'string' ? meta.campaign_label : null
}

/** Real Meta Campaign name, when the Ads API lookup succeeded. */
function metaCampaignName(l: ConsultationLead): string | null {
  const meta = readMeta(l)
  return typeof meta?.campaign_name === 'string' && meta.campaign_name
    ? meta.campaign_name
    : null
}

/** Campaign project short label: 「海防 · 获客」 / 「胡志明 · 获客」. */
const VN_PLACE_BY_TOKEN: Record<string, string> = {
  haiphong: '海防',
  hp: '海防',
  hcm: '胡志明',
  hochiminh: '胡志明',
  saigon: '胡志明',
  tphcm: '胡志明',
  hanoi: '河内',
  hn: '河内',
  danang: '岘港',
  bacgiang: '北江',
  bg: '北江',
  haiduong: '海阳',
  binhduong: '平阳',
  dongnai: '同奈',
  longan: '隆安',
  cantho: '芹苴',
  nghean: '义安',
  thanhhoa: '清化',
  quangninh: '广宁',
  khanhhoa: '庆和',
  hue: '顺化',
}

function metaShortLabel(l: ConsultationLead): string | null {
  const campaign = metaCampaignName(l) ?? ''
  const label = metaCampaignLabel(l) ?? ''
  const haystack = `${campaign} ${label}`.trim()
  if (!haystack) return null

  const tokens = haystack
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

  const place = tokens
    .map((token) => VN_PLACE_BY_TOKEN[token])
    .find(Boolean)

  const kind = /招商|partner|dealer|distributor/i.test(haystack)
    ? '招商'
    : '获客'

  if (place) return `${place} · ${kind}`
  if (label && label !== 'Meta 获客' && label !== 'Meta 招商') return label
  if (campaign) return campaign
  return null
}

/** Original Meta lead time, stored in attribution for backfilled rows. */
function metaCreatedAt(l: ConsultationLead): string | null {
  if (!l.attribution || typeof l.attribution !== 'object') return null
  const meta = (l.attribution as { meta?: { created_time?: unknown } }).meta
  return typeof meta?.created_time === 'string' ? meta.created_time : null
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
  const followUp = lead.follow_up_note ? (
    <p className="mt-2 border-t border-uk-line pt-2 text-xs leading-snug text-uk-slate">
      <span className="font-cw-bold text-uk-navy">跟进：</span>
      {lead.follow_up_note}
    </p>
  ) : null

  if (lead.source !== 'meta_instant_form' || raw.length === 0) {
    return (
      <div>
        <HomeDetailsCell lead={lead} />
        {followUp}
      </div>
    )
  }

  const preview = raw.slice(0, 4)

  return (
    <div className="min-w-0 max-w-full space-y-1 text-xs leading-tight">
      {preview.map((entry) => (
        <div key={entry.key} className="flex gap-1.5">
          <span className="shrink-0 break-words text-uk-slate">{entry.key}:</span>
          <span className="min-w-0 break-words text-uk-navy">{entry.value}</span>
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
                <span className="shrink-0 break-words text-uk-slate">{entry.key}:</span>
                <span className="min-w-0 break-words text-uk-navy">{entry.value}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      {followUp}
    </div>
  )
}

/** Attribution arrives as jsonb (object); tolerate a JSON string too. */
function readAttribution(value: unknown): LeadAttribution | null {
  if (!value) return null
  if (typeof value === 'string') {
    try {
      return sanitizeAttribution(JSON.parse(value))
    } catch {
      return null
    }
  }
  return sanitizeAttribution(value)
}

const SOURCE_BADGE: Record<SourceKind, { label: string; className: string }> = {
  google: { label: 'Google Ads', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  'google-organic': { label: 'Google organic', className: 'bg-green-50 text-green-700 border-green-200' },
  chatgpt: { label: 'ChatGPT', className: 'bg-violet-50 text-violet-700 border-violet-200' },
  facebook: { label: 'Facebook Ads', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  campaign: { label: 'Campaign', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  referral: { label: 'Referral', className: 'bg-uk-line/40 text-uk-slate border-transparent' },
  browser: { label: 'Browser', className: 'bg-uk-line/40 text-uk-slate border-transparent' },
  direct: { label: 'Direct', className: 'bg-uk-line/40 text-uk-slate border-transparent' },
}

function safeHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

/** Friendly name for an app referrer / web host shown under the badge. */
function referrerLabel(referrer: string): string {
  const value = referrer.toLowerCase()
  if (value.includes('com.google.android.googlequicksearchbox')) return 'Google App'
  if (value.includes('com.android.chrome')) return 'Chrome'
  if (value.includes('com.facebook.katana')) return 'Facebook App'
  if (value.includes('com.instagram.android')) return 'Instagram'
  if (value.includes('com.google.android.gm')) return 'Gmail'
  return safeHost(referrer)
}

/** Source badge + campaign/referrer line; full parameters in the tooltip. */
function SourceCell({ lead }: { lead: ConsultationLead }) {
  // Meta Instant Form rows carry their own `meta` payload (campaign ids,
  // raw answers) rather than the flat UTM shape this cell classifies.
  if (lead.source === 'meta_instant_form') {
    const meta = readMeta(lead)
    const label = metaCampaignLabel(lead)
    const campaign = metaCampaignName(lead)
    const adName =
      typeof meta?.ad_name === 'string' && meta.ad_name ? meta.ad_name : null
    const adsetName =
      typeof meta?.adset_name === 'string' && meta.adset_name
        ? meta.adset_name
        : null
    const short = metaShortLabel(lead)
    const tooltip = [
      campaign ? `Campaign: ${campaign}` : label ? `标签: ${label}` : null,
      adsetName ? `Ad set: ${adsetName}` : null,
      adName ? `Ad: ${adName}` : null,
    ]
      .filter(Boolean)
      .join('\n')
    return (
      <div
        className="flex min-w-0 max-w-full flex-col items-start gap-1"
        title={tooltip || undefined}
      >
        <Badge variant="outline" className="max-w-full">
          <span className="min-w-0 truncate">{short ?? 'Meta 获客'}</span>
        </Badge>
        {adName && (
          <span className="block max-w-full truncate text-xs leading-tight text-uk-slate">
            {adName}
          </span>
        )}
      </div>
    )
  }

  const a = readAttribution(lead.attribution)
  const badge = SOURCE_BADGE[classifySource(a)]
  const detail =
    a?.utm_campaign ??
    a?.utm_content ??
    a?.utm_source ??
    (a?.referrer ? referrerLabel(a.referrer) : undefined)
  const tooltip = a
    ? Object.entries(a)
        .filter(([, v]) => typeof v === 'string' && v)
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n')
    : undefined

  return (
    <div className="flex min-w-0 max-w-full flex-col items-start gap-1" title={tooltip}>
      <Badge variant="muted" className={`max-w-full ${badge.className}`}>
        <span className="min-w-0 truncate">{badge.label}</span>
      </Badge>
      {detail && (
        <span
          className="max-w-full truncate text-xs leading-tight text-uk-slate"
          title={detail}
        >
          {detail}
        </span>
      )}
    </div>
  )
}

export function LeadsTable({
  leads,
  hideEmail = false,
}: {
  leads: ConsultationLead[]
  /** Hide the 邮箱 column (Meta Instant Form leads have no real email). */
  hideEmail?: boolean
}) {
  const [rows, setRows] = useState(leads)

  useEffect(() => {
    setRows(leads)
  }, [leads])

  const [pending, setPending] = useState<{
    id: string
    status: string
    label: string
    title: string
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  const saveStatus = async (note: string) => {
    if (!pending) return
    setSaving(true)
    setModalError(null)
    try {
      const res = await fetch(`/api/admin/leads/${pending.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: pending.status, note }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean
        status?: string
        error?: string
      }
      if (!res.ok || !json.success) {
        throw new Error(json.error || '更新失败，请重试。')
      }
      setRows((prev) =>
        prev.map((row) =>
          row.id === pending.id
            ? {
                ...row,
                status: json.status ?? pending.status,
                follow_up_note: note,
                last_follow_up_at: new Date().toISOString(),
              }
            : row,
        ),
      )
      setPending(null)
    } catch (error) {
      setModalError(
        error instanceof Error ? error.message : '更新失败，请重试。',
      )
    } finally {
      setSaving(false)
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
    <>
      <div className="overflow-x-auto rounded-2xl border border-uk-line bg-white">
      <Table className="table-fixed min-w-[1100px]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[11%] px-2">时间</TableHead>
            <TableHead className={`px-2 ${hideEmail ? 'w-[13%]' : 'w-[9%]'}`}>
              姓名
            </TableHead>
            {!hideEmail && (
              <TableHead className="w-[14%] px-2">邮箱</TableHead>
            )}
            <TableHead className={`px-2 ${hideEmail ? 'w-[12%]' : 'w-[10%]'}`}>
              电话
            </TableHead>
            <TableHead className={`px-2 ${hideEmail ? 'w-[11%]' : 'w-[9%]'}`}>
              城市
            </TableHead>
            <TableHead className="w-[12%] px-2">来源</TableHead>
            <TableHead className={`px-2 ${hideEmail ? 'w-[29%]' : 'w-[23%]'}`}>
              详情
            </TableHead>
            <TableHead className="w-[12%] px-2">状态</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((l) => {
            const name = [l.salutation, l.first_name, l.last_name]
              .filter(Boolean)
              .join(' ')
            const status = l.status || 'new'
            const invalidEmail = isInvalidEmail(l.email)
            return (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span>
                      {formatDateTime(
                        l.meta_created_at ??
                          metaCreatedAt(l) ??
                          l.created_at,
                      )}
                    </span>
                    {wasResubmitted(l) && (
                      <Badge
                        variant="muted"
                        title="重新提交（updated_at > created_at）"
                      >
                        U
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="break-words">{name || '-'}</TableCell>
                {!hideEmail && (
                  <TableCell className="break-all">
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
                )}
                <TableCell>{l.phone || '-'}</TableCell>
                <TableCell
                  className="break-words"
                  title={l.city || l.region || undefined}
                >
                  {l.city || l.region || '-'}
                </TableCell>
                <TableCell className="break-words">
                  <SourceCell lead={l} />
                </TableCell>
                <TableCell className="break-words align-top">
                  <DetailsCell lead={l} />
                </TableCell>
                <TableCell>
                  <select
                    value={status}
                    disabled={saving}
                    onChange={(e) => {
                      const option = STATUS_OPTIONS.find(
                        (candidate) => candidate.value === e.target.value,
                      )
                      setModalError(null)
                      setPending({
                        id: l.id,
                        status: e.target.value,
                        label: option?.label ?? e.target.value,
                        title: name || l.email || l.id,
                      })
                    }}
                    className="h-8 w-full rounded-md border border-uk-line bg-white px-1 text-xs text-uk-navy focus:border-uk-teal focus:outline-none disabled:opacity-50"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      </div>

      {pending && (
        <FollowUpModal
          title={pending.title}
          statusLabel={pending.label}
          busy={saving}
          error={modalError}
          onCancel={() => {
            if (saving) return
            setPending(null)
            setModalError(null)
          }}
          onSave={saveStatus}
        />
      )}
    </>
  )
}