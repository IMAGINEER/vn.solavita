// /api/admin/meta-leads/[id]/status
//   POST  mark a vn_meta_leads row as a new CRM stage and push the
//         stage change to Meta's Conversions API.
//
// Body: { status: 'new' | 'contacted' | 'qualified', dryRun?: boolean }
//
// The status write and the Meta send are separate concerns: the status
// is always saved, even when Meta is unreachable or the access token
// is not configured yet — the operator's follow-up work must not be
// blocked by an integration hiccup. The send outcome is recorded on
// the row (`last_event_name`, `last_sent_at`, `last_error`) and
// returned to the admin table.
//
// `dryRun: true` builds the exact payload but does not call Meta and
// returns it, so the integration can be verified before a dataset
// token is added. The payload contains SHA-256 hashes only.

import { NextResponse, type NextRequest } from 'next/server'
import { requireApiFullAdmin } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import {
  buildLeadEvent,
  isMetaLeadStatus,
  sendLeadStatusEvent,
  META_EVENT_BY_STATUS,
  type MetaLeadStatus,
} from '@/lib/meta/capi'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface Ctx {
  params: Promise<{ id: string }>
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const gate = await requireApiFullAdmin()
  if ('response' in gate) return gate.response

  const { id } = await ctx.params
  if (!UUID_RE.test(id)) {
    return NextResponse.json(
      { success: false, error: 'Invalid id' },
      { status: 400 },
    )
  }

  const body = await req.json().catch(() => null)
  const status =
    body && typeof body === 'object'
      ? (body as Record<string, unknown>).status
      : null
  const dryRun = Boolean(
    body && typeof body === 'object'
      ? (body as Record<string, unknown>).dryRun
      : false,
  )

  if (!isMetaLeadStatus(status)) {
    return NextResponse.json(
      { success: false, error: 'Invalid status' },
      { status: 400 },
    )
  }

  const { data: lead, error: lookupError } = await supabase
    .from('vn_meta_leads')
    .select('id, email, phone, meta_lead_id, status')
    .eq('id', id)
    .maybeSingle()

  if (lookupError) {
    console.error('[/api/admin/meta-leads/status] lookup error:', lookupError)
    return NextResponse.json(
      { success: false, error: lookupError.message },
      { status: 500 },
    )
  }
  if (!lead) {
    return NextResponse.json(
      { success: false, error: 'Not found' },
      { status: 404 },
    )
  }

  // ── 1. Save the CRM stage ───────────────────────────────────────
  const eventName = META_EVENT_BY_STATUS[status as MetaLeadStatus]
  const { error: updateError } = await supabase
    .from('vn_meta_leads')
    .update({ status, last_event_name: eventName })
    .eq('id', id)

  if (updateError) {
    console.error('[/api/admin/meta-leads/status] update error:', updateError)
    return NextResponse.json(
      { success: false, error: updateError.message },
      { status: 500 },
    )
  }

  if (dryRun) {
    // Deterministic preview: same builder, no send, no send-bookkeeping.
    const event = buildLeadEvent(
      {
        email: lead.email as string | null,
        phone: lead.phone as string | null,
        metaLeadId: lead.meta_lead_id as string | null,
      },
      status as MetaLeadStatus,
    )
    return NextResponse.json({
      success: true,
      dryRun: true,
      status,
      eventName,
      payload: { data: [event] },
    })
  }

  // ── 2. Push the stage change to Meta ────────────────────────────
  const result = await sendLeadStatusEvent(
    {
      email: lead.email as string | null,
      phone: lead.phone as string | null,
      metaLeadId: lead.meta_lead_id as string | null,
    },
    status as MetaLeadStatus,
  )

  const sentAt = result.ok ? new Date().toISOString() : null
  const bookkeeping = result.ok
    ? { last_sent_at: sentAt, last_error: null }
    : { last_error: result.error ?? 'Unknown Meta error' }

  const { error: bookkeepingError } = await supabase
    .from('vn_meta_leads')
    .update(bookkeeping)
    .eq('id', id)

  if (bookkeepingError) {
    // The stage change itself is already saved; log and still report
    // the send outcome so the operator knows what Meta saw.
    console.error(
      '[/api/admin/meta-leads/status] bookkeeping update failed:',
      bookkeepingError,
    )
  }

  return NextResponse.json({
    success: true,
    status,
    eventName,
    sent: result.ok,
    skipped: result.skipped,
    error: result.error ?? null,
    lastSentAt: sentAt,
  })
}