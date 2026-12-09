-- كتالوج الأماكن العراقية: مفتاح ثابت لإعادة الاستيراد بلا تكرار + صورة خارجية مع نسبتها
ALTER TABLE places ADD COLUMN IF NOT EXISTS ext_key text;
ALTER TABLE places ADD COLUMN IF NOT EXISTS photo_url text NOT NULL DEFAULT '';
ALTER TABLE places ADD COLUMN IF NOT EXISTS photo_credit text NOT NULL DEFAULT '';
ALTER TABLE places ADD COLUMN IF NOT EXISTS wiki_title text NOT NULL DEFAULT '';
ALTER TABLE places ADD COLUMN IF NOT EXISTS coord_approx boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS places_ext_key_uq ON places (ext_key) WHERE ext_key IS NOT NULL;
