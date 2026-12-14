import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

/**
 * Backfill the original Meta lead created_time onto existing partner rows.
 * The historical import wrote created_at = import time, which made old
 * leads look like they arrived in December.
 *
 * POST /api/meta/sync-lead-times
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
  creative?: { object_story_spec?: unknown }
}

interface LeadRow {
  id: string
  created_time?: string
}

interface GraphList<T> {
  data?: T[]
  paging?: { next?: string }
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

  let leadsSeen = 0
  let updated = 0
  let failed = 0

  try {
    let adsUrl: string | undefined = withToken(
      `https://graph.facebook.com/${GRAPH_VERSION}/${AD_ACCOUNT}/ads?fields=id,creative{object_story_spec}&limit=100`,
      PAGE_TOKEN,
    )
    let adPages = 0

    while (adsUrl && adPages < 30) {
      const adsRes = await fetch(adsUrl, { cache: 'no-store' })
      const adsJson = (await adsRes.json().catch(() => ({}))) as GraphList<AdRow>
      adPages++
      if (!adsRes.ok) throw new Error(`Graph ads ${adsRes.status}`)

      for (const ad of adsJson.data ?? []) {
        if (!findFormId(ad.creative?.object_story_spec)) continue
        let leadsUrl: string | undefined = withToken(
          `https://graph.facebook.com/${GRAPH_VERSION}/${ad.id}/leads?fields=id,created_time&limit=100`,
          PAGE_TOKEN,
        )
        let leadPages = 0
        while (leadsUrl && leadPages < 50) {
          const leadsRes = await fetch(leadsUrl, { cache: 'no-store' })
          const leadsJson = (await leadsRes.json().catch(() => ({}))) as GraphList<LeadRow>
          leadPages++
          if (!leadsRes.ok) throw new Error(`Graph leads ${leadsRes.status}`)

          for (const lead of leadsJson.data ?? []) {
            leadsSeen++
            const at = lead.created_time
              ? new Date(lead.created_time).toISOString()
              : null
            if (!at) continue
            const { data, error } = await supabase
              .from('vn_partner_leads')
              .update({ meta_created_at: at })
              .eq('meta_lead_id', lead.id)
              .select('id')
            if (error) {
              failed++
              console.error('[/api/meta/sync-lead-times] update failed:', error.message)
            } else {
              updated += data?.length ?? 0
            }
          }
          leadsUrl = leadsJson.paging?.next
        }
      }
      adsUrl = adsJson.paging?.next
    }

    return NextResponse.json({ success: true, leadsSeen, updated, failed })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        leadsSeen,
        updated,
        failed,
        error: error instanceof Error ? error.message : 'Sync failed',
      },
      { status: 500 },
    )
  }
}