import {
  fetchMetaLead,
  saveMetaLead,
  verifyMetaSignature,
} from '@/lib/meta/leadgen'

/**
 * Meta Lead Ads webhook (Instant Forms) — Vietnam.
 *
 *   GET  — Meta's subscription handshake (`hub.challenge`).
 *   POST — a new lead notification. Meta only sends the `leadgen_id`;
 *          the answer set is fetched from the Graph API and written to
 *          `consultation_leads` (country = 'vn'), plus
 *          `vn_partner_leads` when the form is routed to the partner
 *          pipeline.
 *
 * The route is public by necessity: Meta authenticates with
 * `X-Hub-Signature-256`, not an Authorization header.
 */

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface LeadgenValue {
  leadgen_id?: string | number
  form_id?: string | number
  ad_id?: string | number
  adgroup_id?: string | number
  campaign_id?: string | number
}

interface LeadgenChange {
  field?: string
  value?: LeadgenValue
}

interface WebhookBody {
  object?: string
  entry?: Array<{ changes?: LeadgenChange[] }>
}

export async function GET(request: Request) {
  const verifyToken = process.env.META_VERIFY_TOKEN?.trim()
  if (!verifyToken) {
    return new Response('META_VERIFY_TOKEN is not configured', { status: 503 })
  }

  const params = new URL(request.url).searchParams
  const mode = params.get('hub.mode')
  const token = params.get('hub.verify_token')
  const challenge = params.get('hub.challenge')

  if (mode === 'subscribe' && token === verifyToken) {
    return new Response(challenge ?? '', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    })
  }

  return new Response('Forbidden', { status: 403 })
}

export async function POST(request: Request) {
  const appSecret = process.env.META_APP_SECRET?.trim()
  if (!appSecret) {
    return new Response('META_APP_SECRET is not configured', { status: 503 })
  }

  const rawBody = await request.text()

  if (
    !verifyMetaSignature(
      rawBody,
      request.headers.get('x-hub-signature-256'),
      appSecret,
    )
  ) {
    return new Response('Invalid signature', { status: 401 })
  }

  let body: WebhookBody
  try {
    body = JSON.parse(rawBody) as WebhookBody
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  let received = 0
  let hadError = false

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'leadgen') continue

      const value = change.value ?? {}
      const leadgenId = value.leadgen_id ? String(value.leadgen_id) : ''
      if (!leadgenId) continue

      try {
        const payload = await fetchMetaLead(leadgenId)
        await saveMetaLead(
          {
            leadgenId,
            formId: value.form_id ? String(value.form_id) : undefined,
            adId: value.ad_id ? String(value.ad_id) : undefined,
            adsetId: value.adgroup_id ? String(value.adgroup_id) : undefined,
            campaignId: value.campaign_id
              ? String(value.campaign_id)
              : undefined,
          },
          payload,
        )
        received += 1
      } catch (error) {
        hadError = true
        // Never log the field values — they are PII. The leadgen id is
        // enough to find the failed lead in Meta's Lead Ads UI.
        console.error(
          `[meta/leadgen] lead ${leadgenId} failed:`,
          error instanceof Error ? error.message : error,
        )
      }
    }
  }

  // Non-2xx makes Meta retry. Both writes are idempotent (consultation
  // by country + email, partner by meta_lead_id), so a retry is safe.
  if (hadError) {
    return new Response('Some leads could not be processed', { status: 500 })
  }

  return Response.json({ received })
}