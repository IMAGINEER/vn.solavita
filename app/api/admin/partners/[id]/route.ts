// /api/admin/partners/[id]
//   PATCH  set the status of one vn_partner_leads row
//
// Gated by requireApiAdmin(). Used by the 状态 actions on
// /admin/partners:
//   - 标记已联系 → status 'contacted'
//   - 已参会     → status 'attended'
// 'new' is accepted too so a mis-click can be undone from the UI.
//
// The endpoint writes ONLY `status` (+ the trigger maintains
// `updated_at`); contact details are never editable through it.

import { NextResponse, type NextRequest } from 'next/server'
import { requireApiAdmin } from '@/lib/auth'
import { isRestrictedAdmin } from '@/lib/admin-access'
import { supabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const STATUSES = ['new', 'contacted', 'attended'] as const
type PartnerStatus = (typeof STATUSES)[number]

interface Ctx {
  params: Promise<{ id: string }>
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

  if (typeof status !== 'string' || !STATUSES.includes(status as PartnerStatus)) {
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
    .from('vn_partner_leads')
    .select('follow_up_log, source')
    .eq('id', id)
    .maybeSingle()

  if (readError) {
    console.error('[/api/admin/partners/[id]] read error:', readError)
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

  // Restricted accounts can only touch Meta 招商 rows.
  if (
    isRestrictedAdmin(gate.user) &&
    (current as { source?: string | null }).source !== 'meta_instant_form'
  ) {
    return NextResponse.json(
      { success: false, error: 'Forbidden' },
      { status: 403 },
    )
  }

  const now = new Date().toISOString()
  const existingLog = Array.isArray(
    (current as { follow_up_log?: unknown }).follow_up_log,
  )
    ? ((current as { follow_up_log: unknown[] }).follow_up_log)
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
    .from('vn_partner_leads')
    .update({
      status,
      follow_up_note: note,
      last_follow_up_at: now,
      follow_up_log: nextLog,
    })
    .eq('id', id)
    .select('id, status')
    .maybeSingle()

  if (error) {
    console.error('[/api/admin/partners/[id]] update error:', error)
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

  return NextResponse.json({ success: true, id: data.id, status: data.status })
}