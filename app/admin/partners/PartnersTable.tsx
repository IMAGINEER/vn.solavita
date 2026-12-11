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
import { Badge, type BadgeVariant } from '@/components/ui/badge'

export interface PartnerLead {
  id: string
  full_name: string
  company: string
  email: string
  whatsapp: string | null
  partner_track: string
  tracking_code: string | null
  event_ids: string | null
  message: string | null
  status: string | null
  created_at: string
  updated_at: string
  source?: string | null
  meta_lead_id?: string | null
  meta_form_id?: string | null
  meta_campaign_id?: string | null
  meta_campaign_name?: string | null
  meta_campaign_label?: string | null
  meta_ad_id?: string | null
  meta_adset_id?: string | null
  meta_adset_name?: string | null
  meta_ad_name?: string | null
  raw_field_data?: unknown
}

export type PartnerTab = 'gold' | 'general' | 'meta'

export interface PartnersTableProps {
  partners: PartnerLead[]
  total: number
  page: number
  pageSize: number
  tab: PartnerTab
  campaign: string | null
  campaigns: string[]
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

const TRACK_VARIANT: Record<string, BadgeVariant> = {
  installer: 'success',
  business: 'muted',
  'core-service': 'success',
  'certified-installer': 'success',
  'lead-partner': 'muted',
  'meta-instant-form': 'outline',
}

const TRACK_LABEL: Record<string, string> = {
  installer: '安装单位',
  business: '能源 / 企业',
  'core-service': '经销代理',
  'certified-installer': '安装合作伙伴',
  'lead-partner': '商业合作伙伴',
  'meta-instant-form': 'Meta 招商',
}

function isInvalidEmail(email: string): boolean {
  return email.toLowerCase().endsWith('@meta.invalid')
}

function partnerRawEntries(
  p: PartnerLead,
): Array<{ key: string; value: string }> {
  if (!Array.isArray(p.raw_field_data)) return []
  return p.raw_field_data
    .map((item) => {
      const record = item as { name?: unknown; values?: unknown }
      const key = typeof record.name === 'string' ? record.name : ''
      const values = Array.isArray(record.values)
        ? record.values.map(String).join(', ')
        : ''
      return { key, value: values }
    })
    .filter((entry) => entry.key && entry.value.trim())
}

const STATUS_OPTIONS = [
  { value: 'new', label: '未联系' },
  { value: 'contacted', label: '已联系' },
  { value: 'attended', label: '已参会' },
] as const

const TAB_LABELS: Record<PartnerTab, string> = {
  gold: '金牌合作伙伴计划',
  general: '合作申请',
  meta: 'Meta 招商',
}

function buildHref(
  tab: PartnerTab,
  page: number,
  campaign: string | null,
): string {
  const params = new URLSearchParams({ tab })
  if (tab === 'meta' && campaign) params.set('campaign', campaign)
  if (page > 1) params.set('page', String(page))
  return `/admin/partners?${params.toString()}`
}

export function PartnersTable({
  partners,
  total,
  page,
  pageSize,
  tab,
  campaign,
  campaigns,
}: PartnersTableProps) {
  const [rows, setRows] = useState<PartnerLead[]>(partners)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)

  useEffect(() => {
    setRows(partners)
  }, [partners])

  const setStatus = async (id: string, status: string) => {
    setSavingId(id)
    setFailedId(null)
    try {
      const res = await fetch(`/api/admin/partners/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean
        status?: string
        error?: string
      }
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed')
      setRows((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, status: json.status ?? status } : r,
        ),
      )
    } catch {
      setFailedId(id)
    } finally {
      setSavingId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-uk-line">
        <div className="flex flex-wrap items-center gap-1">
          {(['gold', 'general', 'meta'] as const).map((key) => (
            <a
              key={key}
              href={buildHref(key, 1, key === 'meta' ? campaign : null)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-cw-bold transition-colors ${
                tab === key
                  ? 'border-uk-teal text-uk-teal-dark'
                  : 'border-transparent text-uk-slate hover:text-uk-navy'
              }`}
            >
              {TAB_LABELS[key]}
            </a>
          ))}
        </div>

        {tab === 'meta' && campaigns.length > 0 && (
          <label className="mb-1.5 inline-flex items-center gap-1.5 text-xs text-uk-slate">
            Campaign
            <select
              value={campaign ?? ''}
              onChange={(e) => {
                window.location.href = buildHref(
                  'meta',
                  1,
                  e.target.value || null,
                )
              }}
              className="h-8 max-w-[18rem] rounded-md border border-uk-line bg-white px-2 text-xs text-uk-navy focus:border-uk-teal focus:outline-none"
            >
              <option value="">全部 Campaign</option>
              {campaigns.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-uk-line bg-white p-12 text-center text-sm text-uk-slate">
          {tab === 'gold'
            ? '暂无金牌合作伙伴计划申请。'
            : tab === 'meta'
              ? '暂无 Meta 招商线索。'
              : '暂无合作申请。'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-uk-line bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>时间</TableHead>
                <TableHead>姓名</TableHead>
                <TableHead>电话</TableHead>
                <TableHead>公司</TableHead>
                <TableHead>邮箱</TableHead>
                <TableHead>合作类型</TableHead>
                <TableHead>Campaign</TableHead>
                <TableHead>广告</TableHead>
                <TableHead className="max-w-[20rem]">简介</TableHead>
                <TableHead>状态</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => {
                const status = p.status || 'new'
                const busy = savingId === p.id
                const typeLabel =
                  tab === 'gold'
                    ? '金牌合作伙伴'
                    : tab === 'meta'
                      ? p.meta_campaign_label || p.meta_campaign_name || 'Meta 招商'
                      : TRACK_LABEL[p.partner_track] ?? p.partner_track
                const raw = partnerRawEntries(p)
                const adLabel =
                  p.meta_adset_name || p.meta_ad_name
                    ? { adset: p.meta_adset_name, ad: p.meta_ad_name }
                    : null

                return (
                  <TableRow key={p.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(p.created_at)}
                    </TableCell>
                    <TableCell className="font-cw-bold">
                      {p.full_name}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {p.whatsapp ? (
                        <a
                          href={`tel:${p.whatsapp}`}
                          className="text-uk-teal-dark hover:underline"
                        >
                          {p.whatsapp}
                        </a>
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell>{p.company || '-'}</TableCell>
                    <TableCell>
                      {isInvalidEmail(p.email) ? (
                        <span className="text-uk-slate">-</span>
                      ) : (
                        <a
                          href={`mailto:${p.email}`}
                          className="text-uk-teal-dark hover:underline"
                        >
                          {p.email}
                        </a>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={TRACK_VARIANT[p.partner_track] ?? 'outline'}>
                        {typeLabel}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[16rem] text-xs text-uk-navy">
                      {p.meta_campaign_name || p.meta_campaign_label || '-'}
                    </TableCell>
                    <TableCell className="max-w-[18rem] text-xs leading-tight">
                      {adLabel ? (
                        <div className="space-y-0.5">
                          {adLabel.adset && (
                            <div className="text-uk-slate">{adLabel.adset}</div>
                          )}
                          {adLabel.ad && (
                            <div className="text-uk-navy">{adLabel.ad}</div>
                          )}
                        </div>
                      ) : (
                        p.tracking_code || '-'
                      )}
                    </TableCell>
                    <TableCell className="max-w-[20rem]">
                      {raw.length === 0 ? (
                        <div className="line-clamp-4 whitespace-pre-line">
                          {p.message || '-'}
                        </div>
                      ) : (
                        <details>
                          <summary className="cursor-pointer">
                            <div
                              className="line-clamp-4 whitespace-pre-line"
                              title={p.message ?? ''}
                            >
                              {p.message || '-'}
                            </div>
                            <span className="mt-1 inline-block text-[10px] font-cw-bold text-uk-teal-dark">
                              原始表单（{raw.length} 项）
                            </span>
                          </summary>
                          <dl className="mt-2 space-y-1 border-t border-uk-line pt-2 text-xs">
                            {raw.map((entry) => (
                              <div key={entry.key} className="flex gap-1.5">
                                <dt className="shrink-0 text-uk-slate">
                                  {entry.key}:
                                </dt>
                                <dd className="break-words text-uk-navy">
                                  {entry.value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      )}
                    </TableCell>
                    <TableCell>
                      <select
                        value={status}
                        disabled={busy}
                        onChange={(e) => setStatus(p.id, e.target.value)}
                        className={`h-8 rounded-md border bg-white px-2 text-xs text-uk-navy focus:border-uk-teal focus:outline-none disabled:opacity-50 ${
                          status === 'attended'
                            ? 'border-uk-teal/60'
                            : 'border-uk-line'
                        }`}
                      >
                        {STATUS_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      {failedId === p.id && (
                        <p className="mt-1 text-[10px] text-red-600">
                          更新失败
                        </p>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-uk-slate">
        <span>
          共 {total} 条 · 第 {page} / {totalPages} 页
        </span>
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <a
              href={buildHref(tab, page - 1, campaign)}
              className="rounded-md border border-uk-line bg-white px-3 py-1.5 font-cw-bold text-uk-navy hover:border-uk-teal"
            >
              上一页
            </a>
          ) : (
            <span className="rounded-md border border-uk-line bg-white px-3 py-1.5 opacity-40">
              上一页
            </span>
          )}
          {page < totalPages ? (
            <a
              href={buildHref(tab, page + 1, campaign)}
              className="rounded-md border border-uk-line bg-white px-3 py-1.5 font-cw-bold text-uk-navy hover:border-uk-teal"
            >
              下一页
            </a>
          ) : (
            <span className="rounded-md border border-uk-line bg-white px-3 py-1.5 opacity-40">
              下一页
            </span>
          )}
        </div>
      </div>
    </div>
  )
}