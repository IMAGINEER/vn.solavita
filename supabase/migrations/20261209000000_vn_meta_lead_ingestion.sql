-- ============================================================
-- Meta Instant Forms ingestion for Vietnam.
--
-- Customer lead-gen forms land in `consultation_leads`
-- (source = 'meta_instant_form'). Partner / distributor forms also
-- land in `vn_partner_leads` so they appear in /admin/partners.
--
-- The Meta form itself is dynamic: question keys change whenever a
-- form is rebuilt. We therefore keep the full answer set in
-- `raw_field_data` and only promote the fields we can match by
-- keyword. Campaign / sub-track labels are stored as text, not as a
-- DB enum, so a new campaign needs no migration.
--
-- `partner_track` stays a bounded value ('meta-instant-form'); the
-- per-campaign sub-track lives in `meta_campaign_name`.
--
-- Idempotent. Run in the Supabase SQL editor.
-- ============================================================

ALTER TABLE public.vn_partner_leads
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'website',
  ADD COLUMN IF NOT EXISTS meta_lead_id text,
  ADD COLUMN IF NOT EXISTS meta_form_id text,
  ADD COLUMN IF NOT EXISTS meta_campaign_id text,
  ADD COLUMN IF NOT EXISTS meta_ad_id text,
  ADD COLUMN IF NOT EXISTS meta_adset_id text,
  ADD COLUMN IF NOT EXISTS meta_campaign_name text,
  ADD COLUMN IF NOT EXISTS raw_field_data jsonb,
  -- Consent evidence (also added by 20261130000000; repeated here so
  -- this migration is self-contained for a fresh database).
  ADD COLUMN IF NOT EXISTS consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS consent_version text;

COMMENT ON COLUMN public.vn_partner_leads.source IS
  'website | meta_instant_form — where the partner enquiry came from.';
COMMENT ON COLUMN public.vn_partner_leads.meta_lead_id IS
  'Meta leadgen_id. Unique when present, so webhook retries are idempotent.';
COMMENT ON COLUMN public.vn_partner_leads.meta_campaign_name IS
  'Human campaign / sub-track label from META_LEAD_ROUTES; free text.';
COMMENT ON COLUMN public.vn_partner_leads.raw_field_data IS
  'Full Meta field_data array. Preserved because form keys are dynamic.';

-- One row per Meta lead id. Postgres allows multiple NULLs in a
-- regular unique index, so website leads are unaffected.
CREATE UNIQUE INDEX IF NOT EXISTS uq_vn_partner_leads_meta_lead_id
  ON public.vn_partner_leads(meta_lead_id);

CREATE INDEX IF NOT EXISTS idx_vn_partner_leads_source
  ON public.vn_partner_leads(source, created_at DESC);

-- Allow the Meta partner track while keeping the existing three
-- website tracks. NOT VALID skips a full-table scan; new rows are
-- still checked.
ALTER TABLE public.vn_partner_leads
  DROP CONSTRAINT IF EXISTS vn_partner_leads_partner_track_check;

ALTER TABLE public.vn_partner_leads
  ADD CONSTRAINT vn_partner_leads_partner_track_check
  CHECK (partner_track IN (
    'core-service',
    'certified-installer',
    'lead-partner',
    'meta-instant-form'
  )) NOT VALID;