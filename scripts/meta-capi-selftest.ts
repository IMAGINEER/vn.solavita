/**
 * Self-test for the Meta Conversions API payload builder.
 *
 *   node scripts/meta-capi-selftest.ts
 *
 * Runs without network access and without a Meta token: it verifies
 * the parts Meta actually validates on its side — hashed identifiers,
 * `action_source`, `custom_data`, the event name per CRM stage, and
 * the lead_id precision guard — and checks that a missing access
 * token degrades to `skipped` instead of throwing.
 */

import crypto from 'node:crypto'
import {
  buildLeadEvent,
  buildPayload,
  hashEmail,
  hashPhone,
  META_EVENT_BY_STATUS,
  sendLeadStatusEvent,
  type MetaLeadStatus,
} from '../lib/meta/capi.ts'

let failures = 0

function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) {
    failures += 1
    console.error(`✗ ${name}`)
    console.error('  expected:', JSON.stringify(expected))
    console.error('  actual:  ', JSON.stringify(actual))
  } else {
    console.log(`✓ ${name}`)
  }
}

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex')

// 1. Email is trimmed + lower-cased before hashing.
check('hashEmail normalises', hashEmail('  Meta.Test@Example.COM '), sha('meta.test@example.com'))

// 2. Phone keeps digits only (country code, no '+', spaces or dashes).
check('hashPhone strips non-digits', hashPhone('+84 900 000 000'), sha('84900000000'))
check('hashPhone empty → null', hashPhone(' - + '), null)

// 3. Stage → event_name map (matches lib/meta/capi.ts).
check('status map', META_EVENT_BY_STATUS, {
  new: 'Lead',
  contacted: 'Contact',
  qualified: 'Qualified',
})

// 4. Full event shape, with a pinned timestamp.
const event = buildLeadEvent(
  { email: 'meta.test@example.com', phone: '+84900000000', metaLeadId: '1000000000000001' },
  'qualified',
  1_700_000_000,
)

check('event_name', event.event_name, 'Qualified')
check('event_time', event.event_time, 1_700_000_000)
check('action_source', event.action_source, 'system_generated')
check('custom_data', event.custom_data, {
  event_source: 'crm',
  lead_event_source: 'Solavita CRM',
})
check('hashed email', event.user_data.em, [sha('meta.test@example.com')])
check('hashed phone', event.user_data.ph, [sha('84900000000')])
check('lead_id is a safe number', typeof event.user_data.lead_id, 'number')

// 5. A 17-digit id would lose precision as a JSON number → string.
const big = buildLeadEvent(
  { email: null, phone: null, metaLeadId: '10000000000000019' },
  'new',
)
check('17-digit lead_id stays exact', big.user_data.lead_id, '10000000000000019')
check('no identifiers → empty user_data', big.user_data, { lead_id: '10000000000000019' })

// 6. Malformed lead ids are ignored (Meta requires 15-17 digits).
const bad = buildLeadEvent({ email: null, phone: null, metaLeadId: 'abc-123' }, 'new')
check('malformed lead_id dropped', bad.user_data, {})

// 7. Payload shape = what the Graph endpoint receives.
check('payload wraps the event', buildPayload([event]), { data: [event] })

// 8. Missing token → skipped, no throw, no network.
delete process.env.META_CAPI_ACCESS_TOKEN
const statuses: MetaLeadStatus[] = ['new', 'contacted', 'qualified']
for (const status of statuses) {
  const result = await sendLeadStatusEvent(
    { email: 'meta.test@example.com', phone: '+84900000000', metaLeadId: '1000000000000001' },
    status,
  )
  check(`no token → skipped (${status})`, [result.ok, result.skipped], [false, true])
  check(
    `no token keeps payload (${status})`,
    (result.payload.data as Array<{ event_name: string }>)[0].event_name,
    META_EVENT_BY_STATUS[status],
  )
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('\nAll Meta CAPI checks passed.')