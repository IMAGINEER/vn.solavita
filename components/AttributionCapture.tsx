'use client'

import { useEffect } from 'react'
import { captureAttribution, syncAttributionConsent } from '@/lib/attribution'

/**
 * Snapshots the campaign parameters (`?lp=…&utm_*…&gclid/fbclid`) of the
 * landing URL into sessionStorage as soon as the first client render
 * happens, so an in-site navigation cannot drop them before the
 * consultation form is submitted.
 *
 * Advertising click ids are only captured once the visitor granted the
 * marketing purpose — see `readUrlAttribution()`. Non-identifying
 * campaign metadata (utm_*, referrer, paths) is always available. When
 * consent changes, the stored snapshot is reconciled immediately:
 * granting captures the ids, withdrawing strips them.
 *
 * Renders nothing. Placed once in the root layout.
 */
export default function AttributionCapture() {
  useEffect(() => {
    captureAttribution()
  }, [])

  useEffect(() => {
    const sync = () => syncAttributionConsent()
    window.addEventListener('storage', sync)
    // Same-tab consent broadcasts (the storage event does not fire in the
    // tab that wrote the value). Both names are in use across the sites.
    window.addEventListener('solavita:consent-change', sync)
    window.addEventListener('cookie-consent-changed', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('solavita:consent-change', sync)
      window.removeEventListener('cookie-consent-changed', sync)
    }
  }, [])

  return null
}