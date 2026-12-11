// /api/admin/leads/[id]
//   PATCH  set the follow-up status of one VN consultation lead.
//
// Gated by requireApiAdmin(). The endpoint updates only `status` for a
// row with country = 'vn'; contact details are not editable here.

import { NextResponse, type NextRequest } from 'next/server'
import { requireApiAdmin } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const STATUSES = ['new', 'contacted', 'quoted', 'won', 'lost'] as const
type LeadStatus = (typeof STATUSES)[number]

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
    .select('follow_up_log')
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

  return NextResponse.json({ success: true, id: data.id, status: data.status })
}