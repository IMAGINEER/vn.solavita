import { requireAdmin } from '@/lib/auth'
import { isRestrictedAdmin } from '@/lib/admin-access'
import { supabase } from '@/lib/supabase'
import { DataErrorNotice } from '../DataErrorNotice'
import {
  PartnersTable,
  type PartnerLead,
  type PartnerTab,
} from './PartnersTable'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 50
const GOLD_PREFIX = '[Chương trình Đối tác Vàng]'

const COLUMNS =
  'id, full_name, company, email, whatsapp, partner_track, ' +
  'tracking_code, event_ids, message, status, created_at, updated_at, ' +
  'source, meta_lead_id, meta_form_id, meta_campaign_id, ' +
  'meta_campaign_name, meta_campaign_label, meta_ad_id, meta_adset_id, ' +
  'meta_adset_name, meta_ad_name, raw_field_data, ' +
  'follow_up_note, last_follow_up_at, meta_created_at, archived_at'

function readParam(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function PartnersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const user = await requireAdmin()
  const restricted = isRestrictedAdmin(user)

  const params = await searchParams
  const rawTab = readParam(params.tab)
  // Restricted accounts are locked to the Meta 招商 tab.
  const tab: PartnerTab = restricted
    ? 'meta'
    : rawTab === 'general' || rawTab === 'gold' || rawTab === 'archived'
      ? rawTab
      : 'meta'
  const page = Math.max(1, Number(readParam(params.page) ?? '1') || 1)
  const project =
    tab === 'meta' ? readParam(params.project)?.trim() || null : null

  let query = supabase
    .from('vn_partner_leads')
    .select(COLUMNS, { count: 'exact' })
    .neq('source', 'meta_instant_form')
    .is('archived_at', null)

  if (tab === 'archived') {
    query = supabase
      .from('vn_partner_leads')
      .select(COLUMNS, { count: 'exact' })
      .not('archived_at', 'is', null)
  } else if (tab === 'meta') {
    query = supabase
      .from('vn_partner_leads')
      .select(COLUMNS, { count: 'exact' })
      .eq('source', 'meta_instant_form')
      .is('archived_at', null)
  } else if (tab === 'gold') {
    query = query.like('message', `${GOLD_PREFIX}%`)
  } else {
    query = query.or(
      `message.is.null,message.not.like.${GOLD_PREFIX}%`,
    )
  }

  if (project) query = query.eq('meta_campaign_name', project)

  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1
  const { data: rows, error, count } = await query
    .order('created_at', { ascending: false })
    .range(from, to)

  if (error) {
    console.error('[/admin/partners] query failed:', error)
  }

  // Project filter options use the real Meta Campaign name so the
  // 项目 column, the filter and the ad's Campaign all match.
  const { data: projectRows } = await supabase
    .from('vn_partner_leads')
    .select('meta_campaign_name')
    .eq('source', 'meta_instant_form')
    .is('archived_at', null)
    .not('meta_campaign_name', 'is', null)
    .order('meta_campaign_name')
    .limit(1000)

  const projects = Array.from(
    new Set(
      (projectRows ?? [])
        .map((row) => row.meta_campaign_name as string | null)
        .filter((name): name is string => Boolean(name)),
    ),
  )

  const partners = (rows || []) as unknown as PartnerLead[]

  // Counts shown next to each tab. They are independent of the current
  // page and filter, so the operator can see the size of each pipeline.
  // Restricted accounts only get the Meta 招商 count (others stay 0).
  const metaCountQuery = supabase
    .from('vn_partner_leads')
    .select('id', { count: 'exact', head: true })
    .eq('source', 'meta_instant_form')
    .is('archived_at', null)

  let counts: Record<PartnerTab, number>
  if (restricted) {
    const { count: metaCount } = await metaCountQuery
    counts = {
      meta: metaCount ?? 0,
      gold: 0,
      general: 0,
      archived: 0,
    }
  } else {
    const [metaCount, goldCount, generalCount, archivedCount] =
      await Promise.all([
        metaCountQuery,
        supabase
          .from('vn_partner_leads')
          .select('id', { count: 'exact', head: true })
          .neq('source', 'meta_instant_form')
          .is('archived_at', null)
          .like('message', `${GOLD_PREFIX}%`),
        supabase
          .from('vn_partner_leads')
          .select('id', { count: 'exact', head: true })
          .neq('source', 'meta_instant_form')
          .is('archived_at', null)
          .or(`message.is.null,message.not.like.${GOLD_PREFIX}%`),
        supabase
          .from('vn_partner_leads')
          .select('id', { count: 'exact', head: true })
          .not('archived_at', 'is', null),
      ])
    counts = {
      meta: metaCount.count ?? 0,
      gold: goldCount.count ?? 0,
      general: generalCount.count ?? 0,
      archived: archivedCount.count ?? 0,
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-cw-bold text-uk-navy">
          合作申请
        </h1>
        <p className="mt-1 text-sm text-uk-slate">
          {restricted
            ? 'Meta 招商：来自 Meta Instant Form 的招商广告线索，可按 Campaign 项目筛选。'
            : 'Meta 招商、合作申请、招商落地页分开展示，已归档历史线索在「已归档」中；Meta 招商可按 Campaign 项目筛选，广告列展示 Adset、Ad 名称。'}
        </p>
      </div>
      {error ? (
        <DataErrorNotice scope="合作申请" error={error} />
      ) : (
        <PartnersTable
          partners={partners}
          total={count ?? 0}
          page={page}
          pageSize={PAGE_SIZE}
          tab={tab}
          project={project}
          projects={projects}
          counts={counts}
          restricted={restricted}
        />
      )}
    </div>
  )
}