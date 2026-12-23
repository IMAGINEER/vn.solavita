'use client'

import { useEffect, useRef, useState } from 'react'
import { LeadsTable, type ConsultationLead } from './LeadsTable'
import { MetaLeadsTable, type MetaLead } from './MetaLeadsTable'

/**
 * Campaign name for the 项目 filter: the real Meta Campaign name
 * (attribution.meta.campaign_name), falling back to the route label
 * for older rows ingested before ad names were stored.
 */
function metaCampaignName(l: ConsultationLead): string | null {
  let value: unknown = l.attribution
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!value || typeof value !== 'object') return null
  const meta = (
    value as { meta?: { campaign_name?: unknown; campaign_label?: unknown } }
  ).meta
  if (typeof meta?.campaign_name === 'string' && meta.campaign_name) {
    return meta.campaign_name
  }
  if (typeof meta?.campaign_label === 'string' && meta.campaign_label) {
    return meta.campaign_label === 'Meta 获客' ? null : meta.campaign_label
  }
  return null
}

type TabKey = 'web' | 'meta-customer' | 'meta' | 'archived'

/**
 * Four lead views:
 *
 *   - Meta 获客   — active consultation_leads with source =
 *                   'meta_instant_form' (customer lead-gen Instant Forms)
 *   - 网站线索    — consultation_leads from the site's own forms
 *   - Meta合格线索 — vn_meta_leads, the CRM rows pushed to Meta's
 *                   Conversions API. Filled when a Meta 获客 lead is
 *                   marked 已成交 (won → Qualified).
 *   - 已归档      — archived Meta 获客 leads (archived_at set). Archive
 *                   state is separate from follow-up status.
 *
 * Kept as a client component so switching tabs never re-queries the
 * server; all datasets arrive from the page in one render.
 */
export function LeadsTabs({
  leads,
  metaLeads,
  metaError,
  restricted = false,
}: {
  leads: ConsultationLead[]
  metaLeads: MetaLead[]
  /** Set when vn_meta_leads could not be read (e.g. migration not applied). */
  metaError: string | null
  /** Limited accounts: only the Meta 获客 tab is shown. */
  restricted?: boolean
}) {
  const [tab, setTab] = useState<TabKey>('meta-customer')
  const [project, setProject] = useState<string | null>(null)
  const [archivedProject, setArchivedProject] = useState<string | null>(null)

  // Live copy of the server data, refreshed by polling so new leads
  // show up without a page reload. Local UI state (tab, filters, open
  // follow-up modal) is untouched by a refresh.
  const [liveLeads, setLiveLeads] = useState(leads)
  const [liveMetaLeads, setLiveMetaLeads] = useState(metaLeads)
  const [liveMetaError, setLiveMetaError] = useState(metaError)
  const lastPayloadRef = useRef('')

  useEffect(() => {
    setLiveLeads(leads)
  }, [leads])
  useEffect(() => {
    setLiveMetaLeads(metaLeads)
  }, [metaLeads])
  useEffect(() => {
    setLiveMetaError(metaError)
  }, [metaError])

  useEffect(() => {
    let stopped = false
    let inFlight = false

    const poll = async () => {
      if (stopped || inFlight) return
      if (typeof document !== 'undefined' && document.hidden) return
      inFlight = true
      try {
        const res = await fetch('/api/admin/leads/feed', {
          cache: 'no-store',
        })
        if (!res.ok || stopped) return
        const data = (await res.json()) as {
          leads?: ConsultationLead[]
          metaLeads?: MetaLead[]
          metaError?: string | null
        }
        if (!Array.isArray(data.leads)) return
        const nextMetaLeads = Array.isArray(data.metaLeads)
          ? data.metaLeads
          : []
        const serialized = JSON.stringify({
          leads: data.leads,
          metaLeads: nextMetaLeads,
          metaError: data.metaError ?? null,
        })
        if (serialized === lastPayloadRef.current) return
        lastPayloadRef.current = serialized
        setLiveLeads(data.leads)
        setLiveMetaLeads(nextMetaLeads)
        setLiveMetaError(data.metaError ?? null)
      } catch {
        // Network hiccup — keep showing what we have; next tick retries.
      } finally {
        inFlight = false
      }
    }

    const handleVisibility = () => {
      if (!document.hidden) void poll()
    }

    const timer = window.setInterval(() => {
      void poll()
    }, 15_000)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  const activeMetaError = liveMetaError

  const webLeads = liveLeads.filter(
    (l) => l.source !== 'meta_instant_form' && !l.archived_at,
  )
  const metaCustomerLeads = liveLeads.filter(
    (l) => l.source === 'meta_instant_form' && !l.archived_at,
  )
  const archivedLeads = liveLeads.filter(
    (l) => l.source === 'meta_instant_form' && Boolean(l.archived_at),
  )

  const collectProjects = (list: ConsultationLead[]) =>
    Array.from(
      new Set(
        list
          .map(metaCampaignName)
          .filter((name): name is string => Boolean(name)),
      ),
    ).sort()

  const projects = collectProjects(metaCustomerLeads)
  const archivedProjects = collectProjects(archivedLeads)

  const filteredMetaCustomerLeads = project
    ? metaCustomerLeads.filter((l) => metaCampaignName(l) === project)
    : metaCustomerLeads

  const filteredArchivedLeads = archivedProject
    ? archivedLeads.filter((l) => metaCampaignName(l) === archivedProject)
    : archivedLeads

  const projectOptions =
    tab === 'meta-customer'
      ? projects
      : tab === 'archived'
        ? archivedProjects
        : []
  const projectValue = tab === 'archived' ? archivedProject : project
  const onProjectChange =
    tab === 'archived' ? setArchivedProject : setProject

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-uk-line">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              {
                key: 'meta-customer',
                label: 'Meta 获客',
                count: metaCustomerLeads.length,
              },
              { key: 'web', label: '网站线索', count: webLeads.length },
              { key: 'meta', label: 'Meta合格线索', count: liveMetaLeads.length },
              { key: 'archived', label: '已归档', count: archivedLeads.length },
            ] as const
          )
            .filter((t) => !restricted || t.key === 'meta-customer')
            .map((t) => (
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

        {(tab === 'meta-customer' || tab === 'archived') && (
          <label className="mb-1.5 inline-flex items-center gap-1.5 text-xs text-uk-slate">
            项目
            <select
              value={projectValue ?? ''}
              onChange={(e) => onProjectChange(e.target.value || null)}
              className="h-8 max-w-[18rem] rounded-md border border-uk-line bg-white px-2 text-xs text-uk-navy focus:border-uk-teal focus:outline-none"
            >
              <option value="">全部项目</option>
              {projectOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {tab === 'web' && <LeadsTable leads={webLeads} />}

      {tab === 'meta-customer' && (
        <LeadsTable leads={filteredMetaCustomerLeads} hideEmail />
      )}

      {tab === 'meta' && (
        <>
          {activeMetaError && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              vn_meta_leads 读取失败（{activeMetaError}）。若尚未执行
              {' '}supabase/migrations/20261117000000_vn_meta_leads.sql，
              请先在 Supabase SQL Editor 中运行。
            </div>
          )}
          <MetaLeadsTable leads={liveMetaLeads} />
        </>
      )}

      {tab === 'archived' && (
        <LeadsTable leads={filteredArchivedLeads} hideEmail />
      )}
    </div>
  )
}