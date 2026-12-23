// /api/admin/leads/[id]
//   PATCH  set the follow-up status of one VN consultation lead.
//
// Gated by requireApiAdmin(). The endpoint updates only `status` for a
// row with country = 'vn'; contact details are not editable here.

import { NextResponse, type NextRequest } from 'next/server'
import { requireApiAdmin } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { recordQualifiedLead } from '@/lib/meta/qualifiedLeads'
import { isRestrictedAdmin } from '@/lib/admin-access'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const STATUSES = ['new', 'contacted', 'quoted', 'won', 'lost'] as const
type LeadStatus = (typeof STATUSES)[number]

interface Ctx {
  params: Promise<{ id: string }>
}

interface LeadRow {
  follow_up_log?: unknown
  status?: string | null
  source?: string | null
  email?: string | null
  phone?: string | null
  first_name?: string | null
  last_name?: string | null
  city?: string | null
  attribution?: unknown
}

/** attribution.meta.leadgen_id (Meta Lead ID) from the stored jsonb. */
function readMetaLeadgenId(attribution: unknown): string | null {
  let value = attribution
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!value || typeof value !== 'object') return null
  const meta = (value as { meta?: { leadgen_id?: unknown } }).meta
  const id = meta?.leadgen_id
  if (typeof id === 'string' && id) return id
  if (typeof id === 'number') return String(id)
  return null
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const gate = await requireApiAdmin()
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
  const note =
    body && typeof body === 'object' && typeof (body as Record<string, unknown>).note === 'string'
      ? ((body as Record<string, unknown>).note as string).trim().slice(0, 4000)
      : ''

  if (typeof status !== 'string' || !STATUSES.includes(status as LeadStatus)) {
    return NextResponse.json(
      { success: false, error: 'Invalid status' },
      { status: 400 },
    )
  }
  if (!note) {
    return NextResponse.json(
      { success: false, error: 'Note is required' },
      { status: 400 },
    )
  }

  const { data: current, error: readError } = await supabase
    .from('consultation_leads')
    .select(
      'follow_up_log, status, source, email, phone, first_name, last_name, city, attribution',
    )
    .eq('id', id)
    .eq('country', 'vn')
    .maybeSingle()

  if (readError) {
    console.error('[/api/admin/leads/[id]] read error:', readError)
    return NextResponse.json(
      { success: false, error: readError.message },
      { status: 500 },
    )
  }
  if (!current) {
    return NextResponse.json(
      { success: false, error: 'Not found' },
      { status: 404 },
    )
  }

  const now = new Date().toISOString()
  const row = current as unknown as LeadRow

  // Restricted accounts can only touch Meta 获客 rows.
  if (isRestrictedAdmin(gate.user) && row.source !== 'meta_instant_form') {
    return NextResponse.json(
      { success: false, error: 'Forbidden' },
      { status: 403 },
    )
  }
  const existingLog = Array.isArray(row.follow_up_log)
    ? (row.follow_up_log as unknown[])
    : []
  const nextLog = [
    ...existingLog,
    {
      at: now,
      status,
      note,
      by: gate.user.username,
    },
  ].slice(-100)

  const { data, error } = await supabase
    .from('consultation_leads')
    .update({
      status,
      follow_up_note: note,
      last_follow_up_at: now,
      follow_up_log: nextLog,
    })
    .eq('id', id)
    .eq('country', 'vn')
    .select('id, status')
    .maybeSingle()

  if (error) {
    console.error('[/api/admin/leads/[id]] update error:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 },
    )
  }
  if (!data) {
    return NextResponse.json(
      { success: false, error: 'Not found' },
      { status: 404 },
    )
  }

  // ── 已成交 → Meta 合格线索 → Conversions API ────────────────────
  // Only Meta Instant Form customer leads are mirrored. The stage is
  // already saved; a sync failure must never fail this request — the
  // outcome is recorded on the vn_meta_leads row instead.
  if (status === 'won' && row.source === 'meta_instant_form') {
    try {
      await recordQualifiedLead({
        metaLeadId: readMetaLeadgenId(row.attribution),
        fullName:
          [row.first_name, row.last_name].filter(Boolean).join(' ').trim() ||
          null,
        email: row.email ?? null,
        phone: row.phone ?? null,
        city: row.city ?? null,
      })
    } catch (syncError) {
      console.error(
        '[/api/admin/leads/[id]] Meta qualified sync failed:',
        syncError,
      )
    }
  }

  return NextResponse.json({ success: true, id: data.id, status: data.status })
}