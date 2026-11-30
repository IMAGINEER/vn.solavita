-- ============================================================
-- vn_meta_leads — the CRM side of the Meta "Qualified Leads"
-- integration (Conversions API, dataset 1349702563999812).
--
-- Each row is one lead whose funnel status changes are pushed to
-- Meta as server events by `POST /api/admin/meta-leads/[id]/status`
-- (see lib/meta/capi.ts). Raw PII is stored here because the event
-- payload is hashed (SHA-256) at send time; Meta only ever receives
-- the hashes.
--
-- Column contract:
--   meta_lead_id   Meta-generated Lead ID (15-17 digits). Optional —
--                  email/phone matching still works without it.
--   status         CRM funnel stage. CHECK below is NOT VALID so the
--                  migration never fails on a partially-filled table.
--   last_event_name  the event_name most recently sent for this row
--   last_sent_at     when that event was accepted by Meta
--   last_error       the last send failure, NULL after a success
--   is_test          seed / QA rows, excluded from any future reports
--
-- Idempotent. Run in Supabase SQL Editor. Only touches
-- public.vn_meta_leads.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.vn_meta_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meta_lead_id TEXT,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  city TEXT,
  status TEXT NOT NULL DEFAULT 'new',    -- 'new' | 'contacted' | 'qualified'
  last_event_name TEXT,
  last_sent_at TIMESTAMPTZ,
  last_error TEXT,
  is_test BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'vn_meta_leads_status_check'
      AND conrelid = 'public.vn_meta_leads'::regclass
  ) THEN
    ALTER TABLE public.vn_meta_leads
      ADD CONSTRAINT vn_meta_leads_status_check
      CHECK (status IN ('new', 'contacted', 'qualified')) NOT VALID;
  END IF;
END $$;

-- One row per Meta lead id; NULL ids (email/phone-only leads) stay
-- unrestricted.
CREATE UNIQUE INDEX IF NOT EXISTS uq_vn_meta_leads_meta_lead_id
  ON public.vn_meta_leads(meta_lead_id)
  WHERE meta_lead_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_vn_meta_leads_updated_at
  ON public.vn_meta_leads(updated_at DESC);

ALTER TABLE public.vn_meta_leads ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.vn_meta_leads TO service_role;

-- Admin reads / status writes go through the service-role client only.
-- No anon/authenticated policies.

-- Reuse the shared, guarded trigger function (same one the other
-- locale tables use) — do not redefine it here.
DROP TRIGGER IF EXISTS trg_vn_meta_leads_updated_at ON public.vn_meta_leads;
CREATE TRIGGER trg_vn_meta_leads_updated_at
  BEFORE UPDATE ON public.vn_meta_leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── Seed row for the first end-to-end test ──────────────────────
-- Synthetic data only: the email is @example.com and the phone is the
-- Vietnamese example number, so a test event can never be mistaken
-- for a real customer. Idempotent on meta_lead_id.
INSERT INTO public.vn_meta_leads
  (meta_lead_id, full_name, email, phone, city, status, is_test)
SELECT
  '1000000000000001',
  'Meta Test Lead',
  'meta.test@example.com',
  '+84900000000',
  'Hồ Chí Minh',
  'new',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.vn_meta_leads
  WHERE meta_lead_id = '1000000000000001'
);