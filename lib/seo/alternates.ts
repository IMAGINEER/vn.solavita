/**
 * Cross-site canonical + hreflang helpers.
 *
 * Every live Solavita site must declare the SAME cluster, and each URL
 * in it must link back to all the others — Google discards a cluster
 * that is not reciprocal. This module is the mirrored copy of the table
 * that also lives in:
 *
 *   D:\WWW.solavita   (main portal)
 *   D:\Solavita       (de)
 *   D:\IT.solavita    (it)
 *   D:\VN.solavita    (vn)
 *   D:\UK.solavita    (uk)
 *   D:\NG.solavita    (ng)
 *
 * Change one, change all six. `af`, `id`, `my` and `za` are not live and
 * must not be added yet.
 *
 * URL rules (SEO spec, 2026-12):
 *   • https only
 *   • exactly one trailing slash on every path
 *   • query string and fragment stripped from canonical/hreflang values
 */

/** Every hreflang code in the network, in output order. */
export type HreflangCode =
  | 'x-default'
  | 'en'
  | 'de-DE'
  | 'en-GB'
  | 'it-IT'
  | 'vi-VN'
  | 'en-NG'

/** A code that maps to a real site (x-default is an alias of `en`). */
type LiveCode = Exclude<HreflangCode, 'x-default'>

/** Canonical origin per hreflang code. No trailing slash. */
export const HREFLANG_ORIGINS: Record<LiveCode, string> = {
  en: 'https://www.solavita.com',
  'de-DE': 'https://de.solavita.com',
  'en-GB': 'https://uk.solavita.com',
  'it-IT': 'https://it.solavita.com',
  'vi-VN': 'https://vn.solavita.com',
  'en-NG': 'https://ng.solavita.com',
}

/**
 * Static routes that exist, with a genuinely equivalent page, on more
 * than one site. Keyed by the normalized path; the value lists every
 * locale that publishes that exact path.
 *
 * Only routes whose paths are identical across the sites belong here.
 * Country pages that live at different paths (`/ueber-uns` vs
 * `/chi-siamo` vs `/about-us`) are deliberately not clustered: pairing
 * them would claim an equivalence the URL structure does not express,
 * and the spec only asks for same-path mapping.
 *
 * Dynamic detail pages (blog posts, case studies, solution tiers) are
 * site-specific content and never join a cluster.
 *
 * Legal pages (`/privacy`, `/terms`, `/cookies`, `/impressum`,
 * `/datenschutz`, `/agb`) are single-country documents, so they are
 * absent on purpose: they get a self-canonical and no hreflang.
 */
const SHARED_ROUTES: Record<string, readonly LiveCode[]> = {
  '/about-us/': ['en-GB', 'vi-VN', 'en-NG'],
  '/blog/': ['de-DE', 'en-GB', 'it-IT', 'vi-VN', 'en-NG'],
  '/cases/': ['en-GB', 'vi-VN', 'en-NG'],
  '/contact-us/': ['en-GB', 'vi-VN', 'en-NG'],
  '/for-partners/': ['en-GB', 'vi-VN', 'en-NG'],
  '/monitoring-app/': ['vi-VN', 'en-NG'],
  '/products/all-in-one-ess/': ['vi-VN', 'en-NG'],
  '/products/battery/': ['vi-VN', 'en-NG'],
  '/products/inverter/': ['vi-VN', 'en-NG'],
  '/products/module/': ['vi-VN', 'en-NG'],
  '/solutions/business-solar/': ['vi-VN', 'en-NG'],
  '/support/': ['en-GB', 'vi-VN', 'en-NG'],
  '/support/installation/': ['vi-VN', 'en-NG'],
}

/**
 * Normalize a route for canonical/hreflang output: drop the query string
 * and fragment, guarantee a leading slash, collapse `//`, and keep
 * exactly one trailing slash.
 */
export function normalizePath(rawPath: string): string {
  const bare = (rawPath.split(/[?#]/, 1)[0] ?? '/').trim()
  const withLeading = bare.startsWith('/') ? bare : `/${bare}`
  const collapsed = withLeading.replace(/\/{2,}/g, '/')
  if (collapsed === '' || collapsed === '/') return '/'
  return `${collapsed.replace(/\/+$/, '')}/`
}

/** Absolute canonical URL for a route on the given origin. */
export function siteUrl(origin: string, path: string): string {
  return `${origin.replace(/\/+$/, '')}${normalizePath(path)}`
}

/**
 * The hreflang map for a route.
 *
 *   • `/` → the full seven-entry homepage cluster (x-default, en, de-DE,
 *     en-GB, it-IT, vi-VN, en-NG).
 *   • a shared inner route → one entry per site that publishes it.
 *   • anything else (unique page, dynamic detail, legal page) →
 *     `undefined`, i.e. no hreflang at all, only the self-canonical.
 */
export function hreflangsFor(path: string): Record<string, string> | undefined {
  const p = normalizePath(path)

  if (p === '/') {
    return {
      'x-default': `${HREFLANG_ORIGINS.en}/`,
      en: `${HREFLANG_ORIGINS.en}/`,
      'de-DE': `${HREFLANG_ORIGINS['de-DE']}/`,
      'en-GB': `${HREFLANG_ORIGINS['en-GB']}/`,
      'it-IT': `${HREFLANG_ORIGINS['it-IT']}/`,
      'vi-VN': `${HREFLANG_ORIGINS['vi-VN']}/`,
      'en-NG': `${HREFLANG_ORIGINS['en-NG']}/`,
    }
  }

  const live = SHARED_ROUTES[p]
  if (!live || live.length < 2) return undefined

  const out: Record<string, string> = {}
  for (const code of live) {
    out[code] = `${HREFLANG_ORIGINS[code]}${p}`
  }
  return out
}

/** `alternates` object for a page: always canonical, hreflang when shared. */
export function alternatesFor(
  origin: string,
  path: string,
): { canonical: string; languages?: Record<string, string> } {
  const canonical = siteUrl(origin, path)
  const languages = hreflangsFor(path)
  return languages ? { canonical, languages } : { canonical }
}