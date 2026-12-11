-- ============================================================
-- Meta ad / adset / campaign names for the partner CRM.
--
-- The webhook only carries IDs. Names are fetched from the Graph API
-- and stored so /admin/partners can show a Campaign column and an
-- "广告" column (adset + ad) without a live Graph call per row.
--
-- `meta_campaign_name` becomes the real Meta campaign name.
-- `meta_campaign_label` keeps the short route label from
-- META_LEAD_ROUTES ("2026 招商 · 大清贸易").
-- ============================================================

ALTER TABLE public.vn_partner_leads
  ADD COLUMN IF NOT EXISTS meta_campaign_label text,
  ADD COLUMN IF NOT EXISTS meta_adset_name text,
  ADD COLUMN IF NOT EXISTS meta_ad_name text;

-- Preserve the old route labels before the sync overwrites
-- meta_campaign_name with the real campaign name.
UPDATE public.vn_partner_leads
SET meta_campaign_label = meta_campaign_name
WHERE meta_campaign_label IS NULL
  AND meta_campaign_name IS NOT NULL;

COMMENT ON COLUMN public.vn_partner_leads.meta_campaign_label IS
  'Short route label from META_LEAD_ROUTES.';
COMMENT ON COLUMN public.vn_partner_leads.meta_campaign_name IS
  'Real Meta campaign name, synced from the Ads API.';
COMMENT ON COLUMN public.vn_partner_leads.meta_adset_name IS
  'Real Meta ad set name.';
COMMENT ON COLUMN public.vn_partner_leads.meta_ad_name IS
  'Real Meta ad name.';