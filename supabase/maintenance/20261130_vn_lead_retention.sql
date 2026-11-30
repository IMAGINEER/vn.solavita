-- ============================================================
-- VN lead retention review — DRY RUN FIRST
--
-- Not a migration. Run the SELECTs, review the counts, then
-- uncomment the anonymisation block only after the business/legal
-- owner signs off. Never run the DELETE/anonymise block in the same
-- session as the review without a snapshot.
--
-- Policy reflected in /privacy/:
--   * consultation/contact/partner leads: 24 months from last activity
--   * contracted / in-warranty customers: keep per contract + accounting
--   * test rows: delete immediately
-- ============================================================

-- 1. How many non-customer leads are past the 24-month cut-off?
SELECT 'consultation_leads' AS table_name, count(*) AS rows_past_cutoff
FROM public.consultation_leads
WHERE country = 'vn'
  AND updated_at < now() - interval '24 months';

SELECT 'vn_contact_leads' AS table_name, count(*) AS rows_past_cutoff
FROM public.vn_contact_leads
WHERE updated_at < now() - interval '24 months';

SELECT 'vn_partner_leads' AS table_name, count(*) AS rows_past_cutoff
FROM public.vn_partner_leads
WHERE updated_at < now() - interval '24 months';

-- 2. Test / seed rows — safe to delete after review.
--    `vn_meta_leads` is intentionally not queried here: the Meta CAPI
--    table migration (20261117000000_vn_meta_leads.sql) is not applied
--    in this project while CAPI is disabled.
SELECT id, email, created_at
FROM public.consultation_leads
WHERE email LIKE '%@example.com'
   OR email LIKE 'meta.test@%';

-- 3. Anonymisation block. Uncomment only after review + snapshot.
--    Keeps aggregate sizing fields (city, usage, roof) for statistics
--    and removes direct identifiers.
--
-- BEGIN;
--
-- UPDATE public.consultation_leads
-- SET first_name = '[deleted]',
--     last_name  = '[deleted]',
--     email      = concat('deleted+', id, '@invalid.local'),
--     phone      = NULL,
--     updated_at = now()
-- WHERE country = 'vn'
--   AND updated_at < now() - interval '24 months';
--
-- UPDATE public.vn_contact_leads
-- SET first_name = '[deleted]',
--     last_name  = '[deleted]',
--     email      = concat('deleted+', id, '@invalid.local'),
--     phone      = NULL,
--     message    = '[deleted]',
--     updated_at = now()
-- WHERE updated_at < now() - interval '24 months';
--
-- UPDATE public.vn_partner_leads
-- SET full_name = '[deleted]',
--     email     = concat('deleted+', id, '@invalid.local'),
--     whatsapp  = NULL,
--     message   = '[deleted]',
--     updated_at = now()
-- WHERE updated_at < now() - interval '24 months';
--
-- COMMIT;

-- 4. email_logs: keep 12 months, then delete.
-- SELECT count(*) FROM public.email_logs
-- WHERE country = 'vn' AND created_at < now() - interval '12 months';
--
-- DELETE FROM public.email_logs
-- WHERE country = 'vn' AND created_at < now() - interval '12 months';

-- 5. vn_meta_leads: not present in this project while Meta CAPI is
--    disabled. When CAPI is re-enabled and its migration is applied,
--    add a 12-month DELETE here.