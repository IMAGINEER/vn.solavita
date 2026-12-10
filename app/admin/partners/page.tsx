import { requireAdmin } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { DataErrorNotice } from '../DataErrorNotice'
import { PartnersTable, type PartnerLead } from './PartnersTable'

export const dynamic = 'force-dynamic'

export default async function PartnersPage() {
  await requireAdmin()

  // vn_partner_leads is VN-only by table design (no `country` column).
  // The Meta columns are added by 20261209000000_vn_meta_lead_ingestion.sql;
  // fall back to the core set if that migration has not been applied so
  // the page keeps working.
  const coreColumns =
    'id, full_name, company, email, whatsapp, partner_track, ' +
    'tracking_code, event_ids, message, status, created_at, updated_at'

  const metaColumns =
    coreColumns +
    ', source, meta_lead_id, meta_form_id, meta_campaign_id, ' +
    'meta_campaign_name, raw_field_data'

  const runQuery = async (columns: string) =>
    await supabase
      .from('vn_partner_leads')
      .select(columns)
      .order('created_at', { ascending: false })

  let rows: unknown[] | null = null
  let error: { message?: string; code?: string; details?: string | null } | null =
    null

  const full = await runQuery(metaColumns)
  if (full.error) {
    console.warn(
      '[/admin/partners] Meta columns unavailable - falling back to core columns. ' +
        'Apply supabase/migrations/20261209000000_vn_meta_lead_ingestion.sql.',
      full.error,
    )
    const fallback = await runQuery(coreColumns)
    if (fallback.error) {
      error = fallback.error
    } else {
      rows = fallback.data
    }
  } else {
    rows = full.data
  }

  if (error) {
    console.error('[/admin/partners] vn_partner_leads query failed:', error)
  }

  const partners = (rows || []) as unknown as PartnerLead[]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-cw-bold text-uk-navy">
          合作申请
        </h1>
        <p className="mt-1 text-sm text-uk-slate">
          默认显示金牌合作伙伴计划（Chương trình Đối tác Vàng）的报名，可按会议筛选；
          「合作申请」为 vn.solavita.com/for-partners 的其余申请；
          「Meta 招商」为 Instant Form 招商广告线索。均按时间倒序。
        </p>
      </div>
      {error ? (
        <DataErrorNotice scope="合作申请" error={error} />
      ) : (
        <PartnersTable partners={partners} />
      )}
    </div>
  )
}