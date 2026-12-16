/**
 * Lead attribution — where a consultation lead came from.
 *
 * Landing pages are reached with campaign parameters, e.g.
 *
 *   /?lp=gg&utm_source=google&utm_medium=cpc&utm_campaign=uk_solavita_leads
 *     &utm_content=789012345678&gclid=…
 *
 * The consultation wizard is a SPA component: by the time the visitor
 * submits, the URL may already have changed. This module therefore
 * snapshots the parameters on page load into `sessionStorage` (last
 * non-direct touch of the session wins) and hands the snapshot to the
 * form payload.
 *
 * Privacy: only campaign parameters are stored — no cookies, no PII —
 * and the snapshot lives in sessionStorage, so it disappears with the
 * tab. Advertising click ids (`gclid` / `fbclid` / `msclkid`) are only
 * captured after the visitor granted the MARKETING purpose in the
 * cookie banner; `lp`, `utm_*`, the referrer and the paths stay
 * available pre-consent. The server re-sanitizes everything with
 * `sanitizeAttribution()` before writing to the database: only the
 * whitelisted keys below are kept, each capped at MAX_VALUE_LENGTH.
 *
 * The mirrored copy of this file lives in the DE / VN / NG repositories
 * and, in Italian, in the IT repository. Keep the key list identical:
 * all sites write to the same `consultation_leads.attribution` column.
 */

/** Campaign parameters accepted from the URL. Keep in sync with the ads. */
export const ATTRIBUTION_PARAM_KEYS = [
  'lp',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'fbclid',
  'msclkid',
] as const

export type AttributionParamKey = (typeof ATTRIBUTION_PARAM_KEYS)[number]

export interface LeadAttribution extends Partial<Record<AttributionParamKey, string>> {
  /** External referrer URL when the visit was not a paid click. */
  referrer?: string
  /** Path of the page the attribution was captured on (first touch). */
  landing_path?: string
  /** Path of the page the form was submitted from. */
  page_path?: string
}

/** sessionStorage key — survives SPA navigation, dies with the tab. */
const STORAGE_KEY = 'solavita_lead_attribution'

/** Nothing in here ever needs to be longer than this. */
const MAX_VALUE_LENGTH = 200

/** Advertising identifiers, gated behind marketing consent. */
const AD_ID_KEYS: ReadonlyArray<AttributionParamKey> = [
  'gclid',
  'fbclid',
  'msclkid',
]

/** Parameters that mean "this is a paid/ad click". */
const PAID_KEYS: ReadonlyArray<AttributionParamKey> = [
  'lp',
  'utm_source',
  ...AD_ID_KEYS,
]

function clean(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const v = value
    // Strip control characters (log/DB poison) and trim.
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, MAX_VALUE_LENGTH)
  return v || undefined
}

/**
 * Whether the visitor granted the marketing purpose. Reads the shared
 * `cookie_consent` key written by the cookie banner on every site:
 * `{ marketing: true }` in the current shape, or the legacy
 * `"accepted"` string. Never throws (storage may be blocked).
 */
function marketingAllowed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.localStorage.getItem('cookie_consent')
    if (!raw) return false
    if (raw === 'accepted') return true
    if (raw === 'rejected') return false
    const parsed = JSON.parse(raw) as { marketing?: unknown }
    return parsed?.marketing === true
  } catch {
    return false
  }
}

/**
 * Whitelist + sanitize an arbitrary object (used on the server for the
 * request body, where nothing can be trusted).
 *
 * @returns a plain object, or null when nothing usable is left.
 */
export function sanitizeAttribution(raw: unknown): LeadAttribution | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const src = raw as Record<string, unknown>
  const out: LeadAttribution = {}

  for (const key of ATTRIBUTION_PARAM_KEYS) {
    const value = clean(src[key])
    if (value) out[key] = value
  }
  const referrer = clean(src.referrer)
  if (referrer) out.referrer = referrer
  const landingPath = clean(src.landing_path)
  if (landingPath) out.landing_path = landingPath
  const pagePath = clean(src.page_path)
  if (pagePath) out.page_path = pagePath

  return Object.keys(out).length > 0 ? out : null
}

// ── Channel classification (shared by the leads table + dashboard) ──────────

export type SourceKind =
  | 'google'
  | 'facebook'
  | 'campaign'
  | 'referral'
  | 'direct'
  | 'google-organic'
  | 'browser'
  | 'chatgpt'

/** google.com / google.co.uk / google.de — organic search referrals. */
function isGoogleWebReferrer(referrer: string): boolean {
  try {
    const host = new URL(referrer).hostname.toLowerCase()
    return (
      host === 'google.com' ||
      host.endsWith('.google.com') ||
      /^google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host)
    )
  } catch {
    return false
  }
}

/**
 * Which channel produced the lead. Click ids are the strongest signal
 * (`gclid`/`fbclid` exist even when utm_* are stripped), then
 * `utm_source`, then the landing page's own `lp` marker (gg / fb).
 */
export function classifySource(a: LeadAttribution | null): SourceKind {
  if (!a) return 'direct'
  const source = (a.utm_source ?? '').toLowerCase()
  const medium = (a.utm_medium ?? '').toLowerCase()
  const lp = (a.lp ?? '').toLowerCase()
  // `utm_source=google` is only a paid click when the medium is not
  // organic — Google's own organic tagging uses utm_medium=organic.
  if (a.gclid || lp === 'gg' || (source === 'google' && medium !== 'organic')) {
    return 'google'
  }
  if (source === 'google' && medium === 'organic') return 'google-organic'
  if (
    a.fbclid ||
    lp === 'fb' ||
    ['facebook', 'meta', 'fb', 'instagram'].includes(source)
  ) {
    return 'facebook'
  }
  // AI-assistant referrals are tagged with utm_source but carry no ad
  // click id; give the one we actually receive its own badge.
  if (source.includes('chatgpt') || source.includes('openai')) return 'chatgpt'

  if (source || a.utm_campaign) return 'campaign'

  const referrer = (a.referrer ?? '').toLowerCase()
  if (referrer.includes('com.google.android.googlequicksearchbox')) {
    return 'google-organic'
  }
  if (isGoogleWebReferrer(a.referrer ?? '')) return 'google-organic'
  if (referrer.startsWith('android-app://com.android.chrome')) {
    return 'browser'
  }

  if (a.referrer) return 'referral'
  return 'direct'
}

function hasPaidTouch(a: LeadAttribution): boolean {
  return PAID_KEYS.some((key) => Boolean(a[key]))
}

/** Read the campaign parameters from the current URL (client only). */
export function readUrlAttribution(): LeadAttribution | null {
  if (typeof window === 'undefined') return null

  const params = new URLSearchParams(window.location.search)
  const out: LeadAttribution = {}
  const allowIds = marketingAllowed()

  for (const key of ATTRIBUTION_PARAM_KEYS) {
    if (!allowIds && AD_ID_KEYS.includes(key)) continue
    const value = clean(params.get(key))
    if (value) out[key] = value
  }

  // External referrer only — an internal navigation says nothing about
  // the acquisition channel.
  if (document.referrer) {
    try {
      const referrer = new URL(document.referrer)
      if (referrer.host && referrer.host !== window.location.host) {
        out.referrer = referrer.href.slice(0, MAX_VALUE_LENGTH)
      }
    } catch {
      // Malformed referrer — ignore.
    }
  }

  out.landing_path = window.location.pathname
  return out
}

function readStored(): LeadAttribution | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    return raw ? sanitizeAttribution(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

function remember(attribution: LeadAttribution | null): void {
  if (!attribution || typeof window === 'undefined') return
  try {
    const stored = readStored()
    // A paid/ad click replaces whatever came before it (last non-direct
    // touch wins); an organic/direct visit never overwrites a paid touch.
    if (stored && hasPaidTouch(stored) && !hasPaidTouch(attribution)) return
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(attribution))
  } catch {
    // sessionStorage blocked (private mode / quota) — attribution is a
    // nice-to-have, never a reason to break the form.
  }
}

/** Snapshot the current URL into sessionStorage. Called by <AttributionCapture />. */
export function captureAttribution(): void {
  remember(readUrlAttribution())
}

/**
 * Reconcile the stored snapshot with the current consent state.
 *   - marketing granted → capture the click ids from the URL;
 *   - marketing denied  → strip any click id already stored.
 * Non-identifying campaign metadata (utm_*, referrer, paths) is kept.
 */
export function syncAttributionConsent(): void {
  if (typeof window === 'undefined') return

  if (marketingAllowed()) {
    captureAttribution()
    return
  }

  const stored = readStored()
  if (stored) {
    let changed = false
    for (const key of AD_ID_KEYS) {
      if (key in stored) {
        delete stored[key]
        changed = true
      }
    }
    if (changed) {
      try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
      } catch {
        // ignore
      }
    }
  }

  captureAttribution()
}

/**
 * Attribution to send with the form: the stored snapshot when present,
 * otherwise whatever the current URL carries (covers SPA entries that
 * bypass the initial capture).
 */
export function getLeadAttribution(): LeadAttribution | null {
  const fromUrl = readUrlAttribution()
  remember(fromUrl)
  const attribution = readStored() ?? fromUrl
  if (!attribution) return null
  // The page the visitor actually submitted the form from — may differ
  // from `landing_path` after in-site navigation (modal wizard).
  if (typeof window !== 'undefined') {
    attribution.page_path = window.location.pathname
  }
  return attribution
}