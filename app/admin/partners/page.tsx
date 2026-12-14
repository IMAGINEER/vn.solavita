import { requireAdmin } from '@/lib/auth'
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
  'follow_up_note, last_follow_up_at, meta_created_at'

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
  await requireAdmin()

  const params = await searchParams
  const rawTab = readParam(params.tab)
  const tab: PartnerTab =
    rawTab === 'general' || rawTab === 'meta' ? rawTab : 'gold'
  const page = Math.max(1, Number(readParam(params.page) ?? '1') || 1)
  const project =
    tab === 'meta' ? readParam(params.project)?.trim() || null : null

  let query = supabase
    .from('vn_partner_leads')
    .select(COLUMNS, { count: 'exact' })
    .neq('source', 'meta_instant_form')

  if (tab === 'meta') {
    query = supabase
      .from('vn_partner_leads')
      .select(COLUMNS, { count: 'exact' })
      .eq('source', 'meta_instant_form')
  } else if (tab === 'gold') {
    query = query.like('message', `${GOLD_PREFIX}%`)
  } else {
    query = query.or(
      `message.is.null,message.not.like.${GOLD_PREFIX}%`,
    )
  }

  if (project) query = query.eq('meta_campaign_label', project)

  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1
  const { data: rows, error, count } = await query
    .order('created_at', { ascending: false })
    .range(from, to)

  if (error) {
    console.error('[/admin/partners] query failed:', error)
  }

  // Project filter options come from the route label, not the Meta
  // Campaign name (which is shown inside the 广告 column).
  const { data: projectRows } = await supabase
    .from('vn_partner_leads')
    .select('meta_campaign_label')
    .eq('source', 'meta_instant_form')
    .not('meta_campaign_label', 'is', null)
    .order('meta_campaign_label')
    .limit(1000)

  const projects = Array.from(
    new Set(
      (projectRows ?? [])
        .map((row) => row.meta_campaign_label as string | null)
        .filter((name): name is string => Boolean(name)),
    ),
  )

  const partners = (rows || []) as unknown as PartnerLead[]

  // Counts shown next to each tab. They are independent of the current
  // page and filter, so the operator can see the size of each pipeline.
  const [metaCount, goldCount, generalCount] = await Promise.all([
    supabase
      .from('vn_partner_leads')
      .select('id', { count: 'exact', head: true })
      .eq('source', 'meta_instant_form'),
    supabase
      .from('vn_partner_leads')
      .select('id', { count: 'exact', head: true })
      .neq('source', 'meta_instant_form')
      .like('message', `${GOLD_PREFIX}%`),
    supabase
      .from('vn_partner_leads')
      .select('id', { count: 'exact', head: true })
      .neq('source', 'meta_instant_form')
      .or(`message.is.null,message.not.like.${GOLD_PREFIX}%`),
  ])

  const counts = {
    meta: metaCount.count ?? 0,
    gold: goldCount.count ?? 0,
    general: generalCount.count ?? 0,
  } satisfies Record<PartnerTab, number>

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-cw-bold text-uk-navy">
          合作申请
        </h1>
        <p className="mt-1 text-sm text-uk-slate">
          金牌合作伙伴计划、普通合作申请、Meta 招商分开展示；
          Meta 招商可按项目筛选，广告列展示 Campaign、Adset、Ad 名称。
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
        />
      )}
    </div>
  )
}