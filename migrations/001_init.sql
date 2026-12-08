CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  email         text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_uq ON users (lower(email));

CREATE TABLE IF NOT EXISTS places (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  area        text NOT NULL,
  type        char(1) NOT NULL CHECK (type IN ('r', 'h', 'p', 'c', 'a')),
  rating      numeric(2,1) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  featured    boolean NOT NULL DEFAULT false,
  image       text NOT NULL DEFAULT 'sam',
  lat         double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng         double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  description text NOT NULL DEFAULT '',
  phone       text NOT NULL DEFAULT '',
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS places_type_rating_idx ON places (type, rating DESC) WHERE active;
CREATE INDEX IF NOT EXISTS places_rating_idx ON places (rating DESC) WHERE active;
CREATE INDEX IF NOT EXISTS places_search_trgm_idx ON places USING gin ((name || ' ' || area) gin_trgm_ops);

CREATE TABLE IF NOT EXISTS favorites (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id   integer NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, place_id)
);
CREATE INDEX IF NOT EXISTS favorites_place_idx ON favorites (place_id);
