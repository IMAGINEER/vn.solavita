-- ============================================================
-- Follow-up notes and communication log for VN leads.
--
-- Every status change from /admin/leads or /admin/partners can carry
-- a communication record and a note. The latest values are kept in
-- dedicated columns for quick display; the complete history is
-- appended to `follow_up_log` as JSON:
--
--   [{ "at": "...", "status": "contacted",
--      "note": "...", "by": "admin" }]
--
-- Additive and idempotent.
-- ============================================================

ALTER TABLE public.consultation_leads
  ADD COLUMN IF NOT EXISTS follow_up_note text,
  ADD COLUMN IF NOT EXISTS last_follow_up_at timestamptz,
  ADD COLUMN IF NOT EXISTS follow_up_log jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.vn_partner_leads
  ADD COLUMN IF NOT EXISTS follow_up_note text,
  ADD COLUMN IF NOT EXISTS last_follow_up_at timestamptz,
  ADD COLUMN IF NOT EXISTS follow_up_log jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.consultation_leads.follow_up_log IS
  'Append-only follow-up history: status, note, admin, timestamp.';
COMMENT ON COLUMN public.vn_partner_leads.follow_up_log IS
  'Append-only follow-up history: status, note, admin, timestamp.';