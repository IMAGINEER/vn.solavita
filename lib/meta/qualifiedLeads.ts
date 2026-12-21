import { supabase } from '@/lib/supabase'
import {
  META_EVENT_BY_STATUS,
  sendLeadStatusEvent,
  type MetaLeadStatus,
} from './capi'

/**
 * Mirror a Meta Instant Form customer lead into `vn_meta_leads`
 * (admin: "Meta合格线索") and push its CRM stage to Meta's Conversions
 * API. Used when a lead in /admin/leads → Meta 获客 is marked 已成交.
 *
 * The stage is always saved even when Meta cannot be reached — the
 * send outcome is stored on the row (last_event_name / last_sent_at /
 * last_error), same contract as POST /api/admin/meta-leads/[id]/status.
 *
 * Idempotent: if the same stage was already accepted by Meta for this
 * lead, a repeated save does not send again.
 */

export interface QualifiedLeadRecord {
  metaLeadId: string | null
  fullName: string | null
  email: string | null
  phone: string | null
  city: string | null
}

export interface QualifiedLeadSyncResult {
  /** True when Meta accepted the event (or it was already accepted). */
  sent: boolean
  /** True when the call was skipped (CAPI disabled, no token, no identifiers). */
  skipped: boolean
  /** True when a matching row had already sent this stage (no-op). */
  alreadySent: boolean
  eventName: string
  error: string | null
  lastSentAt: string | null
}

/** Meta's placeholder address for phone-only leads — never send it hashed. */
function isPlaceholderEmail(email: string | null): boolean {
  return Boolean(email && email.toLowerCase().endsWith('@meta.invalid'))
}

export async function recordQualifiedLead(
  input: QualifiedLeadRecord,
  status: MetaLeadStatus = 'qualified',
): Promise<QualifiedLeadSyncResult> {
  const eventName = META_EVENT_BY_STATUS[status]

  // meta_lead_id is a partial unique index (WHERE meta_lead_id IS NOT
  // NULL), so PostgREST onConflict upsert is not an option — look up,
  // then insert or update manually.
  let existing: {
    id: string
    status: string
    last_event_name: string | null
    last_sent_at: string | null
  } | null = null

  if (input.metaLeadId) {
    const { data, error } = await supabase
      .from('vn_meta_leads')
      .select('id, status, last_event_name, last_sent_at')
      .eq('meta_lead_id', input.metaLeadId)
      .limit(1)
      .maybeSingle()
    if (error) throw new Error(error.message)
    existing = data
  } else if (input.email) {
    const { data, error } = await supabase
      .from('vn_meta_leads')
      .select('id, status, last_event_name, last_sent_at')
      .eq('email', input.email)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()
    if (error) throw new Error(error.message)
    existing = data
  }

  if (
    existing &&
    existing.status === status &&
    existing.last_event_name === eventName &&
    existing.last_sent_at
  ) {
    return {
      sent: true,
      skipped: false,
      alreadySent: true,
      eventName,
      error: null,
      lastSentAt: existing.last_sent_at,
    }
  }

  const baseRow = {
    full_name: input.fullName,
    email: input.email,
    phone: input.phone,
    city: input.city,
    status,
    last_event_name: eventName,
  }

  let leadId: string
  if (existing) {
    const { error } = await supabase
      .from('vn_meta_leads')
      .update({
        ...baseRow,
        // Never clear an existing Meta lead id with a null from the
        // email-matched lookup.
        ...(input.metaLeadId ? { meta_lead_id: input.metaLeadId } : {}),
      })
      .eq('id', existing.id)
    if (error) throw new Error(error.message)
    leadId = existing.id
  } else {
    const { data, error } = await supabase
      .from('vn_meta_leads')
      .insert({
        ...baseRow,
        meta_lead_id: input.metaLeadId,
        is_test: false,
      })
      .select('id')
      .single()
    if (error || !data) {
      throw new Error(error?.message ?? 'vn_meta_leads insert failed')
    }
    leadId = data.id as string
  }

  const result = await sendLeadStatusEvent(
    {
      email: isPlaceholderEmail(input.email) ? null : input.email,
      phone: input.phone,
      metaLeadId: input.metaLeadId,
    },
    status,
  )

  const sentAt = result.ok ? new Date().toISOString() : null
  const bookkeeping = result.ok
    ? { last_sent_at: sentAt, last_error: null }
    : { last_error: result.error ?? 'Unknown Meta error' }

  const { error: bookkeepingError } = await supabase
    .from('vn_meta_leads')
    .update(bookkeeping)
    .eq('id', leadId)

  if (bookkeepingError) {
    // The stage itself is already saved; log and still report the send
    // outcome so the operator knows what Meta saw.
    console.error(
      '[meta/qualified-leads] bookkeeping update failed:',
      bookkeepingError,
    )
  }

  return {
    sent: result.ok,
    skipped: result.skipped,
    alreadySent: false,
    eventName,
    error: result.ok ? null : result.error ?? 'Unknown Meta error',
    lastSentAt: sentAt,
  }
}