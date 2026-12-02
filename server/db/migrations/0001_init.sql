-- A$AP Sky — initial schema.
--
-- One row per thing the site stores: administrators and their sessions, the
-- catalogue (beats with their licence tiers, sound kits, categories, licence
-- templates, engineering services), the words and settings that shape the
-- public pages, and everything a sale or a booking produces (orders, items,
-- payments, download links, bookings, e-mail records, audit log, media files).
--
-- Conventions:
--   * ids are generated identity columns
--   * money is numeric(12,2) in Rwandan francs
--   * timestamps are timestamptz; dates are date
--   * lists and nested documents are jsonb
--   * every table that is edited has an updated_at column kept current by a trigger

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Administration
-- ---------------------------------------------------------------------------

CREATE TABLE admin_users (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username             text NOT NULL UNIQUE,
  display_name         text NOT NULL DEFAULT 'A$AP Sky Admin',
  -- scrypt hash in the form scrypt$N$r$p$salt$hash; the salt is part of the string.
  password_hash        text NOT NULL,
  must_change_password boolean NOT NULL DEFAULT false,
  last_login_at        timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now()
);

-- Only the SHA-256 of a session token is stored, so a copy of the database
-- does not let anyone sign in.
CREATE TABLE admin_sessions (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id   bigint NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  ip_address text NOT NULL DEFAULT '',
  user_agent text NOT NULL DEFAULT '',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_sessions_admin_id_idx ON admin_sessions (admin_id);
CREATE INDEX admin_sessions_expires_at_idx ON admin_sessions (expires_at);

CREATE TABLE activity_logs (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_username text NOT NULL DEFAULT 'admin',
  action         text NOT NULL,
  entity_type    text,
  entity_id      text,
  details        text NOT NULL DEFAULT '',
  ip_address     text NOT NULL DEFAULT '',
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_logs_created_at_idx ON activity_logs (created_at DESC);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

CREATE TABLE beats (
  id                        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title                     text NOT NULL,
  slug                      text NOT NULL UNIQUE,
  producer_name             text NOT NULL DEFAULT 'A$AP Sky',
  description               text NOT NULL DEFAULT '',
  genre                     text NOT NULL,
  subgenre                  text NOT NULL DEFAULT '',
  bpm                       integer NOT NULL CHECK (bpm > 0),
  musical_key               text NOT NULL,
  duration_seconds          integer NOT NULL DEFAULT 150 CHECK (duration_seconds >= 0),
  duration_label            text NOT NULL DEFAULT '2:30',
  mood                      text NOT NULL DEFAULT '',
  tags                      jsonb NOT NULL DEFAULT '[]'::jsonb,
  artwork_url               text NOT NULL DEFAULT '',
  preview_audio_url         text NOT NULL DEFAULT '',
  waveform_peaks            jsonb NOT NULL DEFAULT '[]'::jsonb,
  audio_source              text NOT NULL DEFAULT 'native' CHECK (audio_source IN ('native', 'soundcloud')),
  soundcloud_url            text NOT NULL DEFAULT '',
  soundcloud_embed_enabled  boolean NOT NULL DEFAULT false,
  soundcloud_display_mode   text NOT NULL DEFAULT 'visual' CHECK (soundcloud_display_mode IN ('visual', 'classic')),
  -- Path inside the private bucket. Never sent to the public pages.
  private_master_path       text NOT NULL DEFAULT '',
  private_master_filename   text NOT NULL DEFAULT '',
  private_master_size       bigint NOT NULL DEFAULT 0 CHECK (private_master_size >= 0),
  private_additional_files  jsonb NOT NULL DEFAULT '[]'::jsonb,
  starting_price_rwf        numeric(12,2) NOT NULL DEFAULT 25000 CHECK (starting_price_rwf >= 0),
  is_featured               boolean NOT NULL DEFAULT false,
  featured_order            integer NOT NULL DEFAULT 0,
  is_available              boolean NOT NULL DEFAULT true,
  is_exclusive_sold         boolean NOT NULL DEFAULT false,
  status                    text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  play_count                integer NOT NULL DEFAULT 0 CHECK (play_count >= 0),
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX beats_status_idx ON beats (status);
CREATE INDEX beats_featured_idx ON beats (is_featured, featured_order);
CREATE INDEX beats_created_at_idx ON beats (created_at DESC);

CREATE TRIGGER beats_set_updated_at BEFORE UPDATE ON beats
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- The licence tiers offered for one beat.
CREATE TABLE beat_licenses (
  id                     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  beat_id                bigint NOT NULL REFERENCES beats(id) ON DELETE CASCADE,
  name                   text NOT NULL,
  tier_type              text NOT NULL DEFAULT 'Basic',
  price_rwf              numeric(12,2) NOT NULL DEFAULT 25000 CHECK (price_rwf >= 0),
  description            text NOT NULL DEFAULT '',
  usage_permissions      text NOT NULL DEFAULT '',
  commercial_permissions text NOT NULL DEFAULT '',
  streaming_limit        text NOT NULL DEFAULT '',
  distribution_limit     text NOT NULL DEFAULT '',
  monetization_allowed   boolean NOT NULL DEFAULT true,
  credit_requirement     text NOT NULL DEFAULT 'Prod. by A$AP Sky',
  is_exclusive           boolean NOT NULL DEFAULT false,
  delivery_formats       text NOT NULL DEFAULT 'MP3 + WAV',
  delivery_file_keys     jsonb NOT NULL DEFAULT '[]'::jsonb,
  full_terms             text NOT NULL DEFAULT '',
  is_enabled             boolean NOT NULL DEFAULT true,
  is_sold                boolean NOT NULL DEFAULT false,
  sort_order             integer NOT NULL DEFAULT 0,
  created_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX beat_licenses_beat_id_idx ON beat_licenses (beat_id, sort_order);

CREATE TABLE categories (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  slug        text NOT NULL,
  type        text NOT NULL DEFAULT 'kit' CHECK (type IN ('kit', 'beat_genre')),
  description text NOT NULL DEFAULT '',
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX categories_active_idx ON categories (is_active, sort_order);

CREATE TABLE sound_kits (
  id                     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title                  text NOT NULL,
  slug                   text NOT NULL UNIQUE,
  creator                text NOT NULL DEFAULT 'A$AP Sky',
  category_id            bigint REFERENCES categories(id) ON DELETE SET NULL,
  category_name          text NOT NULL,
  subcategory            text NOT NULL DEFAULT '',
  short_description      text NOT NULL DEFAULT '',
  description            text NOT NULL DEFAULT '',
  price_rwf              numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_rwf >= 0),
  artwork_url            text NOT NULL DEFAULT '',
  demo_audio_url         text NOT NULL DEFAULT '',
  demo_waveform_peaks    jsonb NOT NULL DEFAULT '[]'::jsonb,
  demo_duration_seconds  integer NOT NULL DEFAULT 0 CHECK (demo_duration_seconds >= 0),
  -- Paths inside the private bucket. Never sent to the public pages.
  private_files          jsonb NOT NULL DEFAULT '[]'::jsonb,
  contents_list          jsonb NOT NULL DEFAULT '[]'::jsonb,
  sample_count           integer NOT NULL DEFAULT 0 CHECK (sample_count >= 0),
  file_formats           text NOT NULL DEFAULT '24-Bit WAV, MIDI',
  compatibility          text NOT NULL DEFAULT 'All Major DAWs (FL Studio, Ableton, Logic Pro)',
  file_size_label        text NOT NULL DEFAULT '',
  version                text NOT NULL DEFAULT '1.0',
  tags                   jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_featured            boolean NOT NULL DEFAULT false,
  featured_order         integer NOT NULL DEFAULT 0,
  is_available           boolean NOT NULL DEFAULT true,
  status                 text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sound_kits_status_idx ON sound_kits (status);
CREATE INDEX sound_kits_category_id_idx ON sound_kits (category_id);
CREATE INDEX sound_kits_created_at_idx ON sound_kits (created_at DESC);

CREATE TRIGGER sound_kits_set_updated_at BEFORE UPDATE ON sound_kits
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Reusable licence tiers the administrator can apply when adding a beat.
CREATE TABLE license_templates (
  id                     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                   text NOT NULL,
  tier_type              text NOT NULL DEFAULT 'Basic',
  default_price_rwf      numeric(12,2) NOT NULL CHECK (default_price_rwf >= 0),
  description            text NOT NULL DEFAULT '',
  usage_permissions      text NOT NULL DEFAULT '',
  commercial_permissions text NOT NULL DEFAULT '',
  streaming_limit        text NOT NULL DEFAULT '',
  distribution_limit     text NOT NULL DEFAULT '',
  monetization_allowed   boolean NOT NULL DEFAULT true,
  credit_requirement     text NOT NULL DEFAULT 'Prod. by A$AP Sky',
  is_exclusive           boolean NOT NULL DEFAULT false,
  delivery_formats       text NOT NULL DEFAULT 'MP3 + WAV',
  full_terms             text NOT NULL DEFAULT '',
  is_active              boolean NOT NULL DEFAULT true,
  sort_order             integer NOT NULL DEFAULT 0,
  created_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX license_templates_sort_idx ON license_templates (sort_order);

CREATE TABLE services (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                text NOT NULL,
  tagline             text NOT NULL DEFAULT '',
  description         text NOT NULL DEFAULT '',
  deliverables        jsonb NOT NULL DEFAULT '[]'::jsonb,
  turnaround          text NOT NULL DEFAULT '',
  starting_price_rwf  numeric(12,2) NOT NULL DEFAULT 0 CHECK (starting_price_rwf >= 0),
  image_url           text NOT NULL DEFAULT '',
  is_active           boolean NOT NULL DEFAULT true,
  sort_order          integer NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX services_active_idx ON services (is_active, sort_order);

CREATE TRIGGER services_set_updated_at BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Site content and settings
-- ---------------------------------------------------------------------------

-- One row per editable section of the public pages (hero, about, policies...).
CREATE TABLE site_content (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  section_key text NOT NULL UNIQUE,
  content     jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER site_content_set_updated_at BEFORE UPDATE ON site_content
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- The single 'general' row holds brand, contact, download and booking settings.
CREATE TABLE site_settings (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  setting_key text NOT NULL UNIQUE,
  settings    jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER site_settings_set_updated_at BEFORE UPDATE ON site_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Orders, payments and delivery
-- ---------------------------------------------------------------------------

CREATE TABLE orders (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_ref        text NOT NULL UNIQUE,
  -- Secret the customer uses to look the order up without an account.
  access_token     text NOT NULL UNIQUE,
  customer_name    text NOT NULL,
  customer_email   text NOT NULL,
  customer_country text NOT NULL DEFAULT 'Rwanda',
  customer_phone   text NOT NULL DEFAULT '',
  subtotal_rwf     numeric(12,2) NOT NULL DEFAULT 0 CHECK (subtotal_rwf >= 0),
  fee_rwf          numeric(12,2) NOT NULL DEFAULT 0 CHECK (fee_rwf >= 0),
  discount_rwf     numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_rwf >= 0),
  total_rwf        numeric(12,2) NOT NULL DEFAULT 0 CHECK (total_rwf >= 0),
  currency         text NOT NULL DEFAULT 'RWF',
  payment_method   text NOT NULL,
  payment_status   text NOT NULL DEFAULT 'Pending'
                   CHECK (payment_status IN ('Pending', 'Successful', 'Failed', 'Cancelled')),
  delivery_status  text NOT NULL DEFAULT 'Awaiting Payment',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_total_matches CHECK (total_rwf = subtotal_rwf + fee_rwf - discount_rwf)
);
CREATE INDEX orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX orders_customer_email_idx ON orders (customer_email);

CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- What was bought. Titles, prices, licence terms and the private file paths
-- are copied here so an order keeps its record even if the product changes
-- later. product_id and license_id are therefore plain numbers, not foreign
-- keys: a beat or licence may be removed while its orders stay.
CREATE TABLE order_items (
  id                               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id                         bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_type                        text NOT NULL CHECK (item_type IN ('beat', 'kit')),
  product_id                       bigint NOT NULL,
  product_title_snapshot           text NOT NULL,
  artwork_url_snapshot             text NOT NULL DEFAULT '',
  license_id                       bigint,
  license_name_snapshot            text NOT NULL DEFAULT '',
  license_terms_snapshot           jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_exclusive_snapshot            boolean NOT NULL DEFAULT false,
  unit_price_rwf                   numeric(12,2) NOT NULL CHECK (unit_price_rwf >= 0),
  quantity                         integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  line_total_rwf                   numeric(12,2) NOT NULL CHECK (line_total_rwf >= 0),
  private_delivery_paths_snapshot  jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at                       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_items_order_id_idx ON order_items (order_id);
CREATE INDEX order_items_product_idx ON order_items (item_type, product_id);

CREATE TABLE payments (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tx_ref               text NOT NULL UNIQUE,
  provider_tx_ref      text,
  order_id             bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_ref            text NOT NULL,
  customer_name        text NOT NULL,
  customer_email       text NOT NULL,
  method               text NOT NULL,
  amount_rwf           numeric(12,2) NOT NULL CHECK (amount_rwf >= 0),
  currency             text NOT NULL DEFAULT 'RWF',
  status               text NOT NULL DEFAULT 'Pending'
                       CHECK (status IN ('Pending', 'Successful', 'Failed', 'Cancelled')),
  provider_name        text NOT NULL DEFAULT '',
  verification_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  verified_at          timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_order_id_idx ON payments (order_id);
CREATE INDEX payments_status_idx ON payments (status);
CREATE INDEX payments_created_at_idx ON payments (created_at DESC);

-- One row per private file a paid order may download, with its own expiry and
-- download limit.
CREATE TABLE download_tokens (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id       bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_item_id  bigint REFERENCES order_items(id) ON DELETE CASCADE,
  token          text NOT NULL UNIQUE,
  customer_email text NOT NULL,
  file_label     text NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'asap-private',
  storage_path   text NOT NULL,
  download_count integer NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  max_downloads  integer NOT NULL DEFAULT 5 CHECK (max_downloads > 0),
  expires_at     timestamptz NOT NULL,
  is_revoked     boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX download_tokens_order_id_idx ON download_tokens (order_id);
CREATE INDEX download_tokens_created_at_idx ON download_tokens (created_at DESC);

-- ---------------------------------------------------------------------------
-- Studio bookings
-- ---------------------------------------------------------------------------

CREATE TABLE bookings (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_ref         text NOT NULL UNIQUE,
  customer_name       text NOT NULL,
  customer_email      text NOT NULL,
  customer_phone      text NOT NULL,
  artist_name         text NOT NULL DEFAULT '',
  service_id          bigint REFERENCES services(id) ON DELETE SET NULL,
  service_name        text NOT NULL,
  preferred_date      date NOT NULL,
  preferred_time      text NOT NULL,
  project_description text NOT NULL,
  additional_notes    text NOT NULL DEFAULT '',
  status              text NOT NULL DEFAULT 'Pending'
                      CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Completed', 'Cancelled')),
  internal_notes      text NOT NULL DEFAULT '',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bookings_status_idx ON bookings (status);
CREATE INDEX bookings_customer_email_idx ON bookings (customer_email);
CREATE INDEX bookings_created_at_idx ON bookings (created_at DESC);

-- Two confirmed sessions can never share a date and time.
CREATE UNIQUE INDEX bookings_one_approved_per_slot
  ON bookings (preferred_date, preferred_time)
  WHERE status = 'Approved';

CREATE TRIGGER bookings_set_updated_at BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- E-mail records and media library
-- ---------------------------------------------------------------------------

-- A record of every message the site would send, whether or not an e-mail
-- provider is configured.
CREATE TABLE email_deliveries (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id        bigint REFERENCES orders(id) ON DELETE SET NULL,
  order_ref       text NOT NULL,
  recipient_email text NOT NULL,
  email_type      text NOT NULL,
  subject         text NOT NULL,
  html_body       text NOT NULL DEFAULT '',
  status          text NOT NULL,
  attempts        integer NOT NULL DEFAULT 1 CHECK (attempts >= 0),
  last_attempt_at timestamptz,
  error_details   text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_deliveries_created_at_idx ON email_deliveries (created_at DESC);

CREATE TABLE media_files (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  filename         text NOT NULL,
  storage_bucket   text NOT NULL,
  storage_path     text NOT NULL,
  public_url       text,
  media_category   text NOT NULL,
  mime_type        text NOT NULL DEFAULT 'application/octet-stream',
  size_bytes       bigint NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  is_private       boolean NOT NULL DEFAULT false,
  associated_type  text,
  associated_id    bigint,
  associated_title text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_files_unique_path UNIQUE (storage_bucket, storage_path)
);
CREATE INDEX media_files_category_idx ON media_files (media_category, is_private);
CREATE INDEX media_files_created_at_idx ON media_files (created_at DESC);
