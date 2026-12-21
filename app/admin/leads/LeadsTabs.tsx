'use client'

import { useState } from 'react'
import { LeadsTable, type ConsultationLead } from './LeadsTable'
import { MetaLeadsTable, type MetaLead } from './MetaLeadsTable'

type TabKey = 'web' | 'meta-customer' | 'meta'

/**
 * Three lead views:
 *
 *   - 网站线索    — consultation_leads from the site's own forms
 *   - Meta 获客   — consultation_leads with source = 'meta_instant_form'
 *                   (customer lead-gen Instant Forms)
 *   - Meta合格线索 — vn_meta_leads, the CRM rows pushed to Meta's
 *                   Conversions API. Filled when a Meta 获客 lead is
 *                   marked 已成交 (won → Qualified).
 *
 * Kept as a client component so switching tabs never re-queries the
 * server; all datasets arrive from the page in one render.
 */
export function LeadsTabs({
  leads,
  metaLeads,
  metaError,
}: {
  leads: ConsultationLead[]
  metaLeads: MetaLead[]
  /** Set when vn_meta_leads could not be read (e.g. migration not applied). */
  metaError: string | null
}) {
  const [tab, setTab] = useState<TabKey>('web')

  const webLeads = leads.filter((l) => l.source !== 'meta_instant_form')
  const metaCustomerLeads = leads.filter(
    (l) => l.source === 'meta_instant_form',
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1 border-b border-uk-line">
        {(
          [
            { key: 'web', label: '网站线索', count: webLeads.length },
            {
              key: 'meta-customer',
              label: 'Meta 获客',
              count: metaCustomerLeads.length,
            },
            { key: 'meta', label: 'Meta合格线索', count: metaLeads.length },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-cw-bold transition-colors ${
              tab === t.key
                ? 'border-uk-teal text-uk-teal-dark'
                : 'border-transparent text-uk-slate hover:text-uk-navy'
            }`}
          >
            {t.label}
            <span className="ml-1.5 text-xs font-normal text-uk-slate">
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {tab === 'web' && <LeadsTable leads={webLeads} />}

      {tab === 'meta-customer' && (
        <>
          <p className="text-xs text-uk-slate">
            来自 Meta Instant Form 的获客广告线索，已写入
            consultation_leads（source = meta_instant_form）。
          </p>
          <LeadsTable leads={metaCustomerLeads} />
        </>
      )}

      {tab === 'meta' && (
        <>
          {metaError && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              vn_meta_leads 读取失败（{metaError}）。若尚未执行
              {' '}supabase/migrations/20261117000000_vn_meta_leads.sql，
              请先在 Supabase SQL Editor 中运行。
            </div>
          )}
          <MetaLeadsTable leads={metaLeads} />
        </>
      )}

      <p className="text-xs text-uk-slate">
        Meta合格线索：在 Meta 获客中标记为已成交的线索会同步到这里并按
        Qualified 事件通过 Conversions API 发送到 Dataset 1349702563999812；
        需要 META_CAPI_ENABLED=true 且配置 META_CAPI_ACCESS_TOKEN 才会真正发送。
      </p>
    </div>
  )
}