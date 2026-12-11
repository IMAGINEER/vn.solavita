import { NextResponse } from 'next/server'
import { saveMetaLead, type MetaLeadPayload } from '@/lib/meta/leadgen'

/**
 * One-off historical Lead Ads import.
 *
 * POST /api/meta/backfill
 * Header: x-backfill-secret: <META_BACKFILL_SECRET>
 *
 * Pulls every ad in META_AD_ACCOUNT_ID, reads its leads from
 * /{ad-id}/leads and feeds each one through the same saveMetaLead()
 * path as the webhook. Idempotent: customer leads dedup by email,
 * partner leads by meta_lead_id.
 *
 * This is intentionally not linked from the admin UI. Keep
 * META_BACKFILL_SECRET unset in production unless a historical import
 * is actually being run.
 */

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

const GRAPH_VERSION = process.env.META_GRAPH_VERSION?.trim() || 'v27.0'
const PAGE_TOKEN = process.env.META_PAGE_TOKEN?.trim()
const AD_ACCOUNT = process.env.META_AD_ACCOUNT_ID?.trim()
const BACKFILL_SECRET = process.env.META_BACKFILL_SECRET?.trim()

interface GraphList<T> {
  data?: T[]
  paging?: { next?: string }
}

interface AdRow {
  id: string
  name?: string
  adset?: { id?: string; name?: string }
  campaign?: { id?: string; name?: string }
  creative?: { object_story_spec?: unknown }
}

interface LeadRow {
  id: string
  created_time?: string
  field_data?: MetaLeadPayload['field_data']
}

function findFormId(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null
  for (const [key, child] of Object.entries(value)) {
    if (/lead_gen_form_id|leadgen_form_id|form_id/i.test(key)) {
      if (typeof child === 'string' && child) return child
      if (typeof child === 'number') return String(child)
    }
    if (typeof child === 'object') {
      const nested = findFormId(child)
      if (nested) return nested
    }
  }
  return null
}

async function graphGet<T>(url: string): Promise<GraphList<T>> {
  const res = await fetch(url, { cache: 'no-store' })
  const json = (await res.json().catch(() => ({}))) as
    | GraphList<T>
    | { error?: { message?: string } }
  if (!res.ok) {
    throw new Error(
      `Graph API ${res.status}: ${
        'error' in json ? json.error?.message : JSON.stringify(json).slice(0, 200)
      }`,
    )
  }
  return json as GraphList<T>
}

function withToken(url: string, token: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`
}

export async function POST(request: Request) {
  if (!BACKFILL_SECRET) {
    return NextResponse.json({ error: 'Backfill is disabled' }, { status: 404 })
  }
  if (request.headers.get('x-backfill-secret') !== BACKFILL_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!PAGE_TOKEN || !AD_ACCOUNT) {
    return NextResponse.json(
      { error: 'META_PAGE_TOKEN or META_AD_ACCOUNT_ID missing' },
      { status: 503 },
    )
  }

  let ads = 0
  let leadsSeen = 0
  let customer = 0
  let partner = 0
  let failed = 0

  try {
    let adsUrl: string | undefined = withToken(
      `https://graph.facebook.com/${GRAPH_VERSION}/${AD_ACCOUNT}/ads?fields=id,name,adset{id,name},campaign{id,name},creative{object_story_spec}&limit=100`,
      PAGE_TOKEN,
    )
    let adPages = 0

    while (adsUrl && adPages < 30) {
      const adPage: GraphList<AdRow> = await graphGet<AdRow>(adsUrl)
      adPages++
      for (const ad of adPage.data ?? []) {
        const formId = findFormId(ad.creative?.object_story_spec)
        if (!formId) continue
        ads++

        let leadsUrl: string | undefined = withToken(
          `https://graph.facebook.com/${GRAPH_VERSION}/${ad.id}/leads?fields=id,created_time,field_data&limit=100`,
          PAGE_TOKEN,
        )
        let leadPages = 0

        while (leadsUrl && leadPages < 50) {
          const leadPage: GraphList<LeadRow> = await graphGet<LeadRow>(leadsUrl)
          leadPages++
          for (const lead of leadPage.data ?? []) {
            leadsSeen++
            try {
              const saved = await saveMetaLead(
                {
                  leadgenId: lead.id,
                  formId,
                  adId: ad.id,
                  adsetId: ad.adset?.id,
                  campaignId: ad.campaign?.id,
                  adName: ad.name ?? null,
                  adsetName: ad.adset?.name ?? null,
                  campaignName: ad.campaign?.name ?? null,
                },
                {
                  id: lead.id,
                  created_time: lead.created_time,
                  field_data: lead.field_data,
                },
              )
              if (saved.route.kind === 'partner') partner++
              else customer++
            } catch (error) {
              failed++
              console.error(
                `[meta/backfill] lead ${lead.id} failed:`,
                error instanceof Error ? error.message : error,
              )
            }
          }
          leadsUrl = leadPage.paging?.next
        }
      }
      adsUrl = adPage.paging?.next
    }

    return NextResponse.json({
      success: failed === 0,
      ads,
      leadsSeen,
      customer,
      partner,
      failed,
    })
  } catch (error) {
    console.error(
      '[meta/backfill] fatal:',
      error instanceof Error ? error.message : error,
    )
    return NextResponse.json(
      {
        success: false,
        ads,
        leadsSeen,
        customer,
        partner,
        failed,
        error: error instanceof Error ? error.message : 'Backfill failed',
      },
      { status: 500 },
    )
  }
}