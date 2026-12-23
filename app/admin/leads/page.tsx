import { requireAdmin } from '@/lib/auth'
import { isRestrictedAdmin } from '@/lib/admin-access'
import { supabase } from '@/lib/supabase'
import { DataErrorNotice } from '../DataErrorNotice'
import { LeadsTabs } from './LeadsTabs'
import type { ConsultationLead } from './LeadsTable'
import type { MetaLead } from './MetaLeadsTable'

export const dynamic = 'force-dynamic'

/**
 * Columns every deployment is guaranteed to have: they are all written
 * by the INSERT in /api/consultation, so a missing one would break
 * lead registration itself.
 */
const LEAD_COLUMNS_CORE =
  'id, salutation, first_name, last_name, email, phone, ' +
  'street, house_number, postal_code, city, ' +
  'region, house_type, roof_type, household_size, electricity_usage, ' +
  'devices, plan_token, country, status, source, attribution, ' +
  'follow_up_note, last_follow_up_at, meta_created_at, created_at, updated_at'

/**
 * Columns added by later migrations. PostgREST rejects the WHOLE
 * select when one of them is missing (42703 "column ... does not
 * exist"), which is how a missing `business_profile` column once made
 * this page render "no leads" while the dashboard counter still said
 * "2". The list is therefore fetched in two steps: full first, and if
 * that fails, the core columns only - so the operator always sees the
 * leads, and the schema gap is logged loudly.
 */
const LEAD_COLUMNS_FULL =
  LEAD_COLUMNS_CORE +
  // Business (C&I) profile attached from /solutions/business-solar
  // — see migration 20261110000000_vn_consultation_business_profile.sql.
  ', business_profile' +
  // Plan lifecycle columns - drive the 4-state Plan badge via
  // `computePlanStatus()` in LeadsTable. See migration
  // 20260902000000_consultation_plan_lifecycle.sql.
  ', plan_sent_at, plan_provider_id, plan_first_opened_at' +
  ', plan_last_opened_at, plan_confirmed_at' +
  // Archive flag - drives the 已归档 tab. Migration
  // 20261221000000_vn_lead_archive.sql.
  ', archived_at'

/**
 * Lead time used for the list order: the original Meta submission time
 * (meta_created_at, falling back to attribution.meta.created_time),
 * else created_at. Backfilled / re-synced rows therefore sort by when
 * the lead was really submitted, not when the row was written.
 */
function leadSortTime(lead: ConsultationLead): number {
  let fromAttribution: string | null = null
  let value: unknown = lead.attribution
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      value = null
    }
  }
  if (value && typeof value === 'object') {
    const meta = (value as { meta?: { created_time?: unknown } }).meta
    if (typeof meta?.created_time === 'string') {
      fromAttribution = meta.created_time
    }
  }
  const candidates = [
    lead.meta_created_at,
    fromAttribution,
    lead.created_at,
  ].filter((v): v is string => Boolean(v))
  for (const candidate of candidates) {
    const t = Date.parse(candidate)
    if (!Number.isNaN(t)) return t
  }
  return 0
}

export default async function LeadsPage() {
  const user = await requireAdmin()
  const restricted = isRestrictedAdmin(user)

  // All Solavita sites (NG/UK/DE/IT) share the same Supabase project.
  // Filter to country='vn' so other sites' rows are never shown here.
  // Order: most recently touched first so re-submitted leads (UPDATE
  // in /api/consultation dedup path) bubble to the top.
  // Restricted accounts only ever receive active Meta 获客 rows.
  const runQuery = async (columns: string, onlyActiveMeta: boolean) => {
    let query = supabase
      .from('consultation_leads')
      .select(columns)
      .eq('country', 'vn')
    if (onlyActiveMeta) {
      query = query.eq('source', 'meta_instant_form').is('archived_at', null)
    }
    return await query
      .order('updated_at', { ascending: false })
      .order('created_at', { ascending: false })
  }

  let rows: unknown[] | null = null
  let error: { message?: string; code?: string; details?: string | null } | null =
    null

  const full = await runQuery(LEAD_COLUMNS_FULL, restricted)
  if (full.error) {
    console.error(
      '[/admin/leads] full lead query failed (missing column?):',
      full.error,
    )
    const fallback = await runQuery(LEAD_COLUMNS_CORE, false)
    if (fallback.error) {
      error = fallback.error
    } else {
      console.warn(
        '[/admin/leads] fell back to the core column set - the database is missing one of: business_profile, plan_sent_at, plan_provider_id, plan_first_opened_at, plan_last_opened_at, plan_confirmed_at. Apply supabase/migrations/20261110000001_vn_consultation_columns_backfill.sql.',
      )
      rows = fallback.data
    }
  } else {
    rows = full.data
  }

  // A failed query must never look like "no leads". Surface it.
  if (error) {
    console.error('[/admin/leads] consultation_leads query failed:', error)
  }

  let leads = (rows || []) as unknown as ConsultationLead[]
  if (restricted) {
    // The core-column fallback cannot filter archived rows in SQL.
    leads = leads.filter(
      (lead) => lead.source === 'meta_instant_form' && !lead.archived_at,
    )
  }
  // Newest real submission on top, oldest at the bottom — independent
  // of when the row was written (backfilled leads keep their slot).
  leads = [...leads].sort((a, b) => leadSortTime(b) - leadSortTime(a))

  // ── Meta合格线索 tab ─────────────────────────────────────────────
  // vn_meta_leads is the Conversions API CRM side (migration
  // 20261117000000_vn_meta_leads.sql). When the table does not exist
  // yet the other leads must still render — the tab reports the schema
  // gap instead of failing the page. Restricted accounts cannot see it.
  let metaLeads: MetaLead[] = []
  let metaError: string | null = null
  if (!restricted) {
    const metaResult = await supabase
      .from('vn_meta_leads')
      .select(
        'id, meta_lead_id, full_name, email, phone, city, status, ' +
          'last_event_name, last_sent_at, last_error, is_test, ' +
          'created_at, updated_at',
      )
      .order('updated_at', { ascending: false })

    if (metaResult.error) {
      console.error(
        '[/admin/leads] vn_meta_leads query failed:',
        metaResult.error,
      )
    }

    metaLeads = (metaResult.data || []) as unknown as MetaLead[]
    metaError = metaResult.error
      ? metaResult.error.message ?? 'unknown error'
      : null
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-cw-bold text-uk-navy">
          潜在客户
        </h1>
        <p className="mt-1 text-sm text-uk-slate">
          {restricted
            ? 'Meta 获客：来自 Meta Instant Form 获客广告的线索，最新在前。'
            : '来自 vn.solavita.com 的咨询请求，最新在前；Meta 获客 为 Instant Form 获客广告线索，Meta合格线索 为 Meta 获客中已成交线索同步至 Conversions API 的记录。'}
        </p>
      </div>
      {error ? (
        <DataErrorNotice scope="潜在客户" error={error} />
      ) : (
        <LeadsTabs
          leads={leads}
          metaLeads={metaLeads}
          metaError={metaError}
          restricted={restricted}
        />
      )}
    </div>
  )
}