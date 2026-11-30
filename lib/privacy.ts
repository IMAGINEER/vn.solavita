/**
 * Privacy-consent constants shared by the public forms and the API
 * routes that persist leads.
 *
 * The version string is what gets written to `consent_version` on each
 * lead row. Bump it whenever the privacy notice or the consent wording
 * changes materially, and keep the old rows untouched — they are the
 * evidence of what the visitor actually agreed to.
 *
 * Legal contact is a role mailbox, not a named individual: the privacy
 * and cookie policies are published under the Vietnamese legal entity
 * and must survive staff changes.
 */
export const PRIVACY_POLICY_VERSION = '2026-11-30'

export const PRIVACY_POLICY_PATH = '/privacy/'

/** Legal/privacy mailbox for data-subject requests and complaints. */
export const LEGAL_CONTACT_EMAIL = 'legal@solavita.com'