// /api/admin/leads/feed
//   GET  same data as /admin/leads, for the client-side polling that
//        inserts new leads into the open page without a refresh.
//
// Gated by requireApiAdmin(). Restricted accounts only receive active
// Meta 获客 rows, identical to the page loader.

import { NextResponse } from 'next/server'
import { requireApiAdmin } from '@/lib/auth'
import { isRestrictedAdmin } from '@/lib/admin-access'
import { fetchAdminLeads } from '@/lib/leads-data'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const gate = await requireApiAdmin()
  if ('response' in gate) return gate.response

  const data = await fetchAdminLeads(isRestrictedAdmin(gate.user))
  return NextResponse.json(data, {
    headers: { 'Cache-Control': 'no-store' },
  })
}