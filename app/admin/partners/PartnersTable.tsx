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
import FollowUpModal from '@/components/admin/FollowUpModal'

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
  follow_up_note?: string | null
  last_follow_up_at?: string | null
  meta_created_at?: string | null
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
  project: string | null
  projects: string[]
  counts: Record<PartnerTab, number>
}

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
  project: string | null,
): string {
  const params = new URLSearchParams({ tab })
  if (tab === 'meta' && project) params.set('project', project)
  if (page > 1) params.set('page', String(page))
  return `/admin/partners?${params.toString()}`
}

export function PartnersTable({
  partners,
  total,
  page,
  pageSize,
  tab,
  project,
  projects,
  counts,
}: PartnersTableProps) {
  const [rows, setRows] = useState<PartnerLead[]>(partners)
  const [pending, setPending] = useState<{
    id: string
    status: string
    label: string
    title: string
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  useEffect(() => {
    setRows(partners)
  }, [partners])

  const saveStatus = async (note: string) => {
    if (!pending) return
    setSaving(true)
    setModalError(null)
    try {
      const res = await fetch(`/api/admin/partners/${pending.id}`, {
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
        prev.map((r) =>
          r.id === pending.id
            ? {
                ...r,
                status: json.status ?? pending.status,
                follow_up_note: note,
                last_follow_up_at: new Date().toISOString(),
              }
            : r,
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

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <>
      <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-uk-line">
        <div className="flex flex-wrap items-center gap-1">
          {(['gold', 'general', 'meta'] as const).map((key) => (
            <a
              key={key}
              href={buildHref(key, 1, key === 'meta' ? project : null)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-cw-bold transition-colors ${
                tab === key
                  ? 'border-uk-teal text-uk-teal-dark'
                  : 'border-transparent text-uk-slate hover:text-uk-navy'
              }`}
            >
              {TAB_LABELS[key]}
              <span className="ml-1.5 text-xs font-normal text-uk-slate">
                {counts[key]}
              </span>
            </a>
          ))}
        </div>

        {tab === 'meta' && projects.length > 0 && (
          <label className="mb-1.5 inline-flex items-center gap-1.5 text-xs text-uk-slate">
            项目
            <select
              value={project ?? ''}
              onChange={(e) => {
                window.location.href = buildHref(
                  'meta',
                  1,
                  e.target.value || null,
                )
              }}
              className="h-8 max-w-[18rem] rounded-md border border-uk-line bg-white px-2 text-xs text-uk-navy focus:border-uk-teal focus:outline-none"
            >
              <option value="">全部项目</option>
              {projects.map((name) => (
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
        <div className="rounded-2xl border border-uk-line bg-white">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[7%] px-2">时间</TableHead>
                <TableHead className="w-[8%] px-2">姓名</TableHead>
                <TableHead className="w-[10%] px-2">电话</TableHead>
                <TableHead className="w-[9%] px-2">公司</TableHead>
                <TableHead className="w-[11%] px-2">邮箱</TableHead>
                <TableHead className="w-[15%] px-2">项目</TableHead>
                <TableHead className="w-[19%] px-2">广告</TableHead>
                <TableHead className="w-[11%] px-2">简介</TableHead>
                <TableHead className="w-[10%] px-2">状态</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => {
                const status = p.status || 'new'
                const projectLabel =
                  p.meta_campaign_label || p.meta_campaign_name || '-'
                const raw = partnerRawEntries(p)
                const adLabel =
                  p.meta_campaign_name || p.meta_adset_name || p.meta_ad_name
                    ? {
                        campaign: p.meta_campaign_name,
                        adset: p.meta_adset_name,
                        ad: p.meta_ad_name,
                      }
                    : null

                return (
                  <TableRow key={p.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(p.meta_created_at ?? p.created_at)}
                    </TableCell>
                    <TableCell className="break-words font-cw-bold">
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
                    <TableCell className="break-words">{p.company || '-'}</TableCell>
                    <TableCell className="break-all">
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
                    <TableCell className="break-words text-xs text-uk-navy">
                      {projectLabel}
                    </TableCell>
                    <TableCell className="break-words text-xs leading-tight">
                      {adLabel ? (
                        <div className="space-y-0.5">
                          {adLabel.campaign && (
                            <div>
                              <span className="text-uk-slate">Campaign: </span>
                              <span className="text-uk-navy">
                                {adLabel.campaign}
                              </span>
                            </div>
                          )}
                          {adLabel.adset && (
                            <div>
                              <span className="text-uk-slate">Adset: </span>
                              <span className="text-uk-navy">
                                {adLabel.adset}
                              </span>
                            </div>
                          )}
                          {adLabel.ad && (
                            <div>
                              <span className="text-uk-slate">Ad: </span>
                              <span className="text-uk-navy">{adLabel.ad}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        p.tracking_code || '-'
                      )}
                    </TableCell>
                    <TableCell className="break-words align-top">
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
                      {p.follow_up_note && (
                        <p className="mt-2 border-t border-uk-line pt-2 text-xs leading-snug text-uk-slate">
                          <span className="font-cw-bold text-uk-navy">
                            跟进：
                          </span>
                          {p.follow_up_note}
                        </p>
                      )}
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
                            id: p.id,
                            status: e.target.value,
                            label: option?.label ?? e.target.value,
                            title: p.full_name || p.email || p.id,
                          })
                        }}
                        className={`h-8 w-full rounded-md border bg-white px-1 text-xs text-uk-navy focus:border-uk-teal focus:outline-none disabled:opacity-50 ${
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
              href={buildHref(tab, page - 1, project)}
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
              href={buildHref(tab, page + 1, project)}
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