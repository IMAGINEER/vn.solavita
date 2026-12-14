-- Preserve the original Meta lead creation time.
-- `created_at` on a historical backfill is the import time, which made
-- old leads look like they arrived on the import date.

ALTER TABLE public.consultation_leads
  ADD COLUMN IF NOT EXISTS meta_created_at timestamptz;

ALTER TABLE public.vn_partner_leads
  ADD COLUMN IF NOT EXISTS meta_created_at timestamptz;

COMMENT ON COLUMN public.consultation_leads.meta_created_at IS
  'Original Meta lead created_time. Admin displays this instead of created_at.';
COMMENT ON COLUMN public.vn_partner_leads.meta_created_at IS
  'Original Meta lead created_time. Admin displays this instead of created_at.';