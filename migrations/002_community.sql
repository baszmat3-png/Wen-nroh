-- المستخدمون: إمكانية الإيقاف
ALTER TABLE users ADD COLUMN IF NOT EXISTS banned boolean NOT NULL DEFAULT false;

-- الأماكن: مراجعة + مالك + صور مرفوعة + تفاصيل الشركات
ALTER TABLE places ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved'
  CHECK (status IN ('pending', 'approved', 'rejected'));
ALTER TABLE places ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE places ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT '{}';
ALTER TABLE places ADD COLUMN IF NOT EXISTS services text NOT NULL DEFAULT '';
ALTER TABLE places ADD COLUMN IF NOT EXISTS website text NOT NULL DEFAULT '';
ALTER TABLE places ADD COLUMN IF NOT EXISTS reject_reason text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS places_status_idx ON places (status) WHERE status <> 'approved';
CREATE INDEX IF NOT EXISTS places_owner_idx ON places (owner_id);

-- الصور المرفوعة (تُخزَّن في القاعدة لأن قرص Render المجاني مؤقت)
CREATE TABLE IF NOT EXISTS images (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  mime       text NOT NULL,
  data       bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS images_owner_idx ON images (owner_id);

-- العروض (تخضع للمراجعة)
CREATE TABLE IF NOT EXISTS offers (
  id            serial PRIMARY KEY,
  place_id      integer NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  owner_id      uuid REFERENCES users(id) ON DELETE SET NULL,
  title         text NOT NULL,
  details       text NOT NULL DEFAULT '',
  price_text    text NOT NULL DEFAULT '',
  valid_until   date,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reject_reason text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS offers_place_idx ON offers (place_id) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS offers_status_idx ON offers (status, id DESC);

-- آخر الأخبار: أخبار وأسئلة وعروض ينشرها المستخدمون
CREATE TABLE IF NOT EXISTS posts (
  id         serial PRIMARY KEY,
  author_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('news', 'question', 'offer')),
  title      text NOT NULL,
  body       text NOT NULL,
  image      text,
  hidden     boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS posts_feed_idx ON posts (id DESC) WHERE NOT hidden;
CREATE INDEX IF NOT EXISTS posts_kind_idx ON posts (kind, id DESC) WHERE NOT hidden;
CREATE INDEX IF NOT EXISTS posts_author_idx ON posts (author_id);

CREATE TABLE IF NOT EXISTS comments (
  id         serial PRIMARY KEY,
  post_id    integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       text NOT NULL,
  hidden     boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS comments_post_idx ON comments (post_id, id);

CREATE TABLE IF NOT EXISTS post_likes (
  post_id    integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS post_likes_user_idx ON post_likes (user_id);
