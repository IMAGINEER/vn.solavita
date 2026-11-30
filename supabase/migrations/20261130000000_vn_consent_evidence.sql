-- ============================================================
-- Consent evidence for VN lead tables.
--
-- Law 91/2025/QH15 requires consent to be explicit and the controller
-- to be able to demonstrate it. A boolean alone is not enough: we need
-- to know *when* consent was received and *which* privacy-notice
-- version the visitor agreed to.
--
-- `consent_at` is written server-side at insert time, never taken from
-- the client. `consent_version` matches `PRIVACY_POLICY_VERSION` in
-- lib/privacy.ts; bump that constant whenever the notice or the
-- consent wording changes materially.
--
-- Existing rows keep consent = false: they predate the checkbox and
-- must not be treated as opted in. Do not backfill them to true.
--
-- Idempotent. Run in the Supabase SQL editor.
-- ============================================================

-- 1. consultation_leads (shared table)
--
-- This table already has `privacy_consent` (boolean) and
-- `consent_version` from the sibling country sites. Reuse them rather
-- than adding a parallel `consent` boolean; only the timestamp is new.
ALTER TABLE public.consultation_leads
  ADD COLUMN IF NOT EXISTS privacy_consent_at timestamptz;

COMMENT ON COLUMN public.consultation_leads.privacy_consent IS
  'Explicit opt-in from the public consultation form. Server-validated, never client-trusted.';
COMMENT ON COLUMN public.consultation_leads.privacy_consent_at IS
  'Server receipt time of the privacy consent. NULL for legacy rows.';
COMMENT ON COLUMN public.consultation_leads.consent_version IS
  'Privacy-notice version shown at consent time (lib/privacy.ts).';

-- 2. vn_contact_leads (consent boolean already exists)
ALTER TABLE public.vn_contact_leads
  ADD COLUMN IF NOT EXISTS consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS consent_version text;

COMMENT ON COLUMN public.vn_contact_leads.consent_at IS
  'Server receipt time of the consent. NULL for legacy rows.';
COMMENT ON COLUMN public.vn_contact_leads.consent_version IS
  'Privacy-notice version shown at consent time (lib/privacy.ts).';

-- 3. vn_partner_leads
ALTER TABLE public.vn_partner_leads
  ADD COLUMN IF NOT EXISTS consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS consent_version text;

COMMENT ON COLUMN public.vn_partner_leads.consent IS
  'Explicit opt-in from the partner enquiry form. Server-validated, never client-trusted.';
COMMENT ON COLUMN public.vn_partner_leads.consent_at IS
  'Server receipt time of the consent. NULL for legacy rows.';
COMMENT ON COLUMN public.vn_partner_leads.consent_version IS
  'Privacy-notice version shown at consent time (lib/privacy.ts).';