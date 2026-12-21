-- ============================================================
-- Archive state for Meta 获客 (consultation_leads, source =
-- 'meta_instant_form') and Meta 招商 (vn_partner_leads, source =
-- 'meta_instant_form').
--
-- archived_at is a separate dimension from the follow-up `status`:
-- NULL = active, non-null = archived. Archiving never touches the
-- contact status. Archived leads are hidden from the active lists and
-- shown in the 已归档 tab instead.
--
-- One-off: archive every existing Meta 获客 / Meta 招商 lead so the
-- active lists start clean; new leads arrive with archived_at NULL.
--
-- Idempotent. Run in the Supabase SQL editor.
-- ============================================================

ALTER TABLE public.consultation_leads
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

ALTER TABLE public.vn_partner_leads
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

COMMENT ON COLUMN public.consultation_leads.archived_at IS
  'Archived timestamp (NULL = active). Separate from follow-up status.';
COMMENT ON COLUMN public.vn_partner_leads.archived_at IS
  'Archived timestamp (NULL = active). Separate from follow-up status.';

UPDATE public.consultation_leads
SET archived_at = now()
WHERE country = 'vn'
  AND source = 'meta_instant_form'
  AND archived_at IS NULL;

UPDATE public.vn_partner_leads
SET archived_at = now()
WHERE source = 'meta_instant_form'
  AND archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_consultation_leads_vn_archived
  ON public.consultation_leads(country, archived_at);

CREATE INDEX IF NOT EXISTS idx_vn_partner_leads_archived
  ON public.vn_partner_leads(source, archived_at);