import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

/**
 * Backfill the real Meta ad / adset / campaign names onto existing
 * partner rows. The original ingestion stored ids only; this endpoint
 * updates rows by meta_ad_id, so it is safe and fast to re-run.
 *
 * POST /api/meta/sync-ad-names
 * Header: x-backfill-secret: <META_BACKFILL_SECRET>
 */

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

const GRAPH_VERSION = process.env.META_GRAPH_VERSION?.trim() || 'v27.0'
const PAGE_TOKEN = process.env.META_PAGE_TOKEN?.trim()
const AD_ACCOUNT = process.env.META_AD_ACCOUNT_ID?.trim()
const BACKFILL_SECRET = process.env.META_BACKFILL_SECRET?.trim()

interface AdRow {
  id: string
  name?: string
  adset?: { name?: string }
  campaign?: { name?: string }
}

interface GraphList<T> {
  data?: T[]
  paging?: { next?: string }
}

function withToken(url: string, token: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`
}

export async function POST(request: Request) {
  if (!BACKFILL_SECRET) {
    return NextResponse.json({ error: 'Disabled' }, { status: 404 })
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
  let updatedRows = 0
  let url: string | undefined = withToken(
    `https://graph.facebook.com/${GRAPH_VERSION}/${AD_ACCOUNT}/ads?fields=id,name,adset{name},campaign{name}&limit=100`,
    PAGE_TOKEN,
  )
  let pages = 0

  try {
    while (url && pages < 30) {
      const res = await fetch(url, { cache: 'no-store' })
      const json = (await res.json().catch(() => ({}))) as GraphList<AdRow>
      if (!res.ok) {
        throw new Error(`Graph API ${res.status}`)
      }
      pages++

      for (const ad of json.data ?? []) {
        ads++
        const { data, error } = await supabase
          .from('vn_partner_leads')
          .update({
            meta_ad_name: ad.name ?? null,
            meta_adset_name: ad.adset?.name ?? null,
            meta_campaign_name: ad.campaign?.name ?? null,
          })
          .eq('meta_ad_id', ad.id)
          .select('id')
        if (error) {
          console.error('[/api/meta/sync-ad-names] update failed:', error.message)
          continue
        }
        updatedRows += data?.length ?? 0
      }

      url = json.paging?.next
    }

    return NextResponse.json({ success: true, ads, updatedRows })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        ads,
        updatedRows,
        error: error instanceof Error ? error.message : 'Sync failed',
      },
      { status: 500 },
    )
  }
}