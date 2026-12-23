import crypto from 'crypto'

/**
 * Meta Conversions API — CRM "Qualified Leads" integration.
 *
 * Sends one server event per lead stage change to Meta's dataset
 * (formerly "pixel") `META_DATASET_ID`, per Meta's lead-CRM guide:
 *
 *   - `event_name`      the CRM stage the lead just moved to
 *   - `event_time`      UNIX seconds of that change
 *   - `action_source`   always `system_generated`
 *   - `custom_data`     `{ event_source: 'crm', lead_event_source: <CRM name> }`
 *   - `user_data`       SHA-256 hashes of email / phone, plus the Meta
 *                       `lead_id` when we have one
 *
 * Meta requires all customer contact information to be hashed before
 * it leaves our server — raw email / phone never appear in the
 * payload (see `hashEmail` / `hashPhone`).
 *
 * Configuration lives in env vars so the token is never in the repo:
 *   META_CAPI_ACCESS_TOKEN       dataset access token (required to send)
 *   META_CAPI_TEST_EVENT_CODE    optional; routes events to the Test
 *                                Events tab in Events Manager
 */

/**
 * Master switch for the CRM → Meta Conversions API integration.
 *
 * Off by default. Meta CAPI is server-side advertising measurement: it
 * sends hashed email/phone identifiers to Meta, which is a separate
 * processing purpose and a cross-border transfer that must be disclosed
 * in the privacy notice and covered by the transfer impact assessment
 * before it is switched on. Flip META_CAPI_ENABLED=true only after that
 * disclosure is published and the legal basis for each lead source is
 * confirmed.
 */
export const META_CAPI_ENABLED = process.env.META_CAPI_ENABLED === 'true'

export const META_API_VERSION = 'v27.0'
/**
 * Dataset (Pixel) that receives the CRM lead-stage events. Override with
 * META_CAPI_DATASET_ID so the VN account's own dataset can be used
 * without a code change.
 */
export const META_DATASET_ID =
  process.env.META_CAPI_DATASET_ID?.trim() || '1349702563999812'
export const META_GRAPH_URL = `https://graph.facebook.com/${META_API_VERSION}/${META_DATASET_ID}/events`

/**
 * `lead_event_source` is the name of the CRM the events come from
 * (Meta's own examples: "HubSpot", "Salesforce", "SAP"). This site is
 * the CRM here, so the label is the site's name — Meta treats it as
 * free text, not an identifier.
 */
export const META_LEAD_EVENT_SOURCE = 'Solavita CRM'

export type MetaLeadStatus = 'new' | 'contacted' | 'qualified'

/**
 * CRM stage → Meta `event_name`.
 *
 * Meta's guide defines event_name as "the name of a critical stage in
 * your CRM" — these are our three stages, named with Meta's standard
 * CRM vocabulary. Changing a key here changes what the admin dropdown
 * stores, so update both together.
 */
export const META_EVENT_BY_STATUS: Record<MetaLeadStatus, string> = {
  new: 'Lead',
  contacted: 'Contact',
  qualified: 'Qualified',
}

export const META_STATUSES = Object.keys(META_EVENT_BY_STATUS) as MetaLeadStatus[]

export function isMetaLeadStatus(value: unknown): value is MetaLeadStatus {
  return typeof value === 'string' && META_STATUSES.includes(value as MetaLeadStatus)
}

// ── Hashing ─────────────────────────────────────────────────────────

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex')
}

/** Meta expects email lower-cased and trimmed, then hashed. */
export function hashEmail(email: string): string {
  return sha256(email.trim().toLowerCase())
}

/**
 * Meta expects a phone number in E.164-style digits (country code
 * included, no `+`, spaces or dashes), then hashed. Returns `null`
 * when there is nothing usable to match on.
 */
export function hashPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, '')
  return digits ? sha256(digits) : null
}

// ── Payload ─────────────────────────────────────────────────────────

export interface MetaLeadInput {
  email: string | null
  phone: string | null
  metaLeadId: string | null
}

export interface MetaLeadEvent {
  event_name: string
  event_time: number
  action_source: 'system_generated'
  custom_data: {
    event_source: 'crm'
    lead_event_source: string
  }
  user_data: {
    em?: string[]
    ph?: string[]
    lead_id?: number | string
  }
}

/**
 * Build one Conversions API event for a stage change.
 *
 * `eventTime` is injectable so the seed test can pin a timestamp.
 * At least one of email / phone / lead_id is required by Meta for
 * matching — if none is present the caller should not send at all
 * (handled by `sendLeadStatusEvent`).
 */
export function buildLeadEvent(
  lead: MetaLeadInput,
  status: MetaLeadStatus,
  eventTime: number = Math.floor(Date.now() / 1000),
): MetaLeadEvent {
  const user_data: MetaLeadEvent['user_data'] = {}

  if (lead.email) user_data.em = [hashEmail(lead.email)]
  if (lead.phone) {
    const ph = hashPhone(lead.phone)
    if (ph) user_data.ph = [ph]
  }

  // Meta Lead IDs are 15-17 digits. JSON numbers lose precision above
  // Number.MAX_SAFE_INTEGER (16 digits can), so anything that would
  // not survive a round-trip is sent as a string instead of silently
  // changing the id.
  const digits = (lead.metaLeadId ?? '').replace(/\D/g, '')
  if (/^\d{15,17}$/.test(digits)) {
    const asNumber = Number(digits)
    user_data.lead_id = Number.isSafeInteger(asNumber) ? asNumber : digits
  }

  return {
    event_name: META_EVENT_BY_STATUS[status],
    event_time: eventTime,
    action_source: 'system_generated',
    custom_data: {
      event_source: 'crm',
      lead_event_source: META_LEAD_EVENT_SOURCE,
    },
    user_data,
  }
}

/** Request body: Meta accepts up to 1000 events per POST. */
export function buildPayload(events: MetaLeadEvent[]) {
  const body: Record<string, unknown> = { data: events }
  const testCode = process.env.META_CAPI_TEST_EVENT_CODE?.trim()
  if (testCode) body.test_event_code = testCode
  return body
}

// ── Send ────────────────────────────────────────────────────────────

export interface MetaSendResult {
  ok: boolean
  /** True when no access token is configured — the event was not sent. */
  skipped: boolean
  error?: string
  payload: Record<string, unknown>
}

/**
 * POST one lead-stage event to Meta.
 *
 * Never throws: a failed send is recorded on the lead row and shown in
 * the admin, and it must not fail the status update the operator just
 * made. `skipped` distinguishes "no token configured" from "Meta
 * rejected the event".
 */
export async function sendLeadStatusEvent(
  lead: MetaLeadInput,
  status: MetaLeadStatus,
): Promise<MetaSendResult> {
  const event = buildLeadEvent(lead, status)
  const payload = buildPayload([event])

  if (!META_CAPI_ENABLED) {
    return {
      ok: false,
      skipped: true,
      error:
        'Meta CAPI đang tắt (META_CAPI_ENABLED != true) — chưa gửi dữ liệu sang Meta.',
      payload,
    }
  }

  if (!event.user_data.em && !event.user_data.ph && !event.user_data.lead_id) {
    return {
      ok: false,
      skipped: true,
      error: 'Thiếu email / số điện thoại / Lead ID để gửi Meta.',
      payload,
    }
  }

  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim()
  if (!token) {
    return {
      ok: false,
      skipped: true,
      error: 'META_CAPI_ACCESS_TOKEN chưa được cấu hình.',
      payload,
    }
  }

  try {
    const res = await fetch(`${META_GRAPH_URL}?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      // Meta can be slow; do not let one call hold the admin request open.
      signal: AbortSignal.timeout(15_000),
    })

    const json = (await res.json().catch(() => null)) as
      | { events_received?: number; fbtrace_id?: string; error?: { message?: string } }
      | null

    if (!res.ok || json?.error) {
      return {
        ok: false,
        skipped: false,
        error:
          json?.error?.message ??
          `Meta API ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`,
        payload,
      }
    }

    return { ok: true, skipped: false, payload }
  } catch (err) {
    return {
      ok: false,
      skipped: false,
      error: err instanceof Error ? err.message : 'Meta request failed',
      payload,
    }
  }
}