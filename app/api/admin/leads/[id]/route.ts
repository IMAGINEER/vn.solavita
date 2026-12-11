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

  if (typeof status !== 'string' || !STATUSES.includes(status as LeadStatus)) {
    return NextResponse.json(
      { success: false, error: 'Invalid status' },
      { status: 400 },
    )
  }

  const { data, error } = await supabase
    .from('consultation_leads')
    .update({ status })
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