/*
  Advartist database schema v1
  Target: PostgreSQL 15 or later, with the postgis and citext extensions.

  Decisions built in:
  - The site is 18+ only. Age is checked at sign-up and only a confirmation
    timestamp is stored (no date of birth).
  - Artists pay a small yearly subscription (about 10 GBP). Only artists with a
    live subscription appear in search.
  - Artist rates can be negotiable.
  - Organisers wait at least 72 hours and are then reviewed by a person. While
    pending they can search within 150 km of their own location but cannot
    contact anyone.
  - Deals and payments between artists and organisers happen in person, so
    nothing about them is stored here.
  - Card details are never stored. The payment provider holds them.

  Not in v1 (later migrations): messaging, reports and blocks, profile blocks
  (themes, galleries, links), search log.
*/

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS citext;

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

CREATE TYPE user_role AS ENUM ('artist', 'organiser', 'admin');
CREATE TYPE account_status AS ENUM ('pending_email', 'active', 'suspended');
CREATE TYPE organiser_status AS ENUM ('pending_review', 'approved', 'rejected');
CREATE TYPE rate_type AS ENUM ('negotiable', 'hourly', 'per_event');
/* What the artist expects the organiser to cover. */
CREATE TYPE travel_expenses_policy AS ENUM ('none', 'partial', 'full', 'negotiable');
CREATE TYPE medium_kind AS ENUM ('instrument', 'discipline', 'style');
CREATE TYPE medium_status AS ENUM ('approved', 'suggested', 'rejected');
CREATE TYPE subscription_status AS ENUM ('active', 'past_due', 'cancelled', 'expired');
CREATE TYPE token_purpose AS ENUM ('email_verification', 'password_reset');

/* ------------------------------------------------------------------ */
/* Helper functions                                                   */
/* ------------------------------------------------------------------ */

CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END
$$;

/*
  Profile locations always come from the chosen place (a city point), never
  from user input, so exact addresses can never be stored or searched.
*/
CREATE FUNCTION set_location_from_place() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  SELECT geom INTO NEW.location FROM places WHERE id = NEW.place_id;
  RETURN NEW;
END
$$;

/* ------------------------------------------------------------------ */
/* Places (city list, for example imported from GeoNames)             */
/* ------------------------------------------------------------------ */

CREATE TABLE places (
  id           bigint PRIMARY KEY,
  name         text NOT NULL,
  region       text,
  country_code char(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  population   integer,
  geom         geography(Point, 4326) NOT NULL
);

CREATE INDEX places_geom_idx ON places USING gist (geom);
CREATE INDEX places_country_name_idx ON places (country_code, lower(name));

/* ------------------------------------------------------------------ */
/* Users and authentication                                           */
/* ------------------------------------------------------------------ */

CREATE TABLE users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email                citext NOT NULL UNIQUE
                         CHECK (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  password_hash        text NOT NULL,
  role                 user_role NOT NULL,
  status               account_status NOT NULL DEFAULT 'pending_email',
  email_verified_at    timestamptz,
  over_18_confirmed_at timestamptz NOT NULL,
  terms_accepted_at    timestamptz NOT NULL,
  terms_version        text NOT NULL,
  last_login_at        timestamptz,
  deleted_at           timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT active_needs_verified_email
    CHECK (status <> 'active' OR email_verified_at IS NOT NULL)
);

CREATE TRIGGER users_updated BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

/* Store only a hash of each token, never the token itself. */
CREATE TABLE auth_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose    token_purpose NOT NULL,
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX auth_tokens_user_idx ON auth_tokens (user_id, purpose);

/* ------------------------------------------------------------------ */
/* Mediums (instruments, disciplines and styles)                      */
/* ------------------------------------------------------------------ */

CREATE TABLE mediums (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         citext NOT NULL,
  kind         medium_kind NOT NULL,
  category     text NOT NULL,
  status       medium_status NOT NULL DEFAULT 'approved',
  suggested_by uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, name)
);

/* ------------------------------------------------------------------ */
/* Artists                                                            */
/* ------------------------------------------------------------------ */

CREATE TABLE artist_profiles (
  user_id          uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  username         citext NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,30}$'),
  display_name     text CHECK (char_length(display_name) <= 80),
  bio              text CHECK (char_length(bio) <= 2000),
  place_id         bigint NOT NULL REFERENCES places (id),
  location         geography(Point, 4326) NOT NULL,
  rate_type        rate_type NOT NULL DEFAULT 'negotiable',
  rate_min         numeric(10, 2) CHECK (rate_min >= 0),
  rate_max         numeric(10, 2) CHECK (rate_max >= 0),
  rate_currency    char(3) CHECK (rate_currency ~ '^[A-Z]{3}$'),
  travel_expenses  travel_expenses_policy NOT NULL DEFAULT 'negotiable',
  travel_radius_km integer CHECK (travel_radius_km BETWEEN 0 AND 20000),
  is_listed        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  /* Negotiable rates may have no figures; fixed rate types need a minimum. */
  CONSTRAINT rate_complete
    CHECK (rate_type = 'negotiable' OR (rate_min IS NOT NULL AND rate_currency IS NOT NULL)),
  CONSTRAINT rate_has_currency
    CHECK ((rate_min IS NULL AND rate_max IS NULL) OR rate_currency IS NOT NULL),
  CONSTRAINT rate_in_order
    CHECK (rate_max IS NULL OR rate_min IS NULL OR rate_max >= rate_min)
);

CREATE INDEX artist_profiles_location_idx ON artist_profiles USING gist (location);

CREATE TRIGGER artist_profiles_location BEFORE INSERT OR UPDATE ON artist_profiles
  FOR EACH ROW EXECUTE FUNCTION set_location_from_place();
CREATE TRIGGER artist_profiles_updated BEFORE UPDATE ON artist_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

/* An artist can have many mediums, with at most one main one. */
CREATE TABLE artist_mediums (
  artist_id  uuid NOT NULL REFERENCES artist_profiles (user_id) ON DELETE CASCADE,
  medium_id  integer NOT NULL REFERENCES mediums (id),
  is_primary boolean NOT NULL DEFAULT false,
  PRIMARY KEY (artist_id, medium_id)
);

CREATE UNIQUE INDEX artist_mediums_one_primary ON artist_mediums (artist_id) WHERE is_primary;
CREATE INDEX artist_mediums_medium_idx ON artist_mediums (medium_id, artist_id);

/*
  An artist with any mediums must have exactly one main medium. The check is
  deferred to the end of the transaction so rows can be added in any order.
*/
CREATE FUNCTION check_primary_medium() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  a uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    a := OLD.artist_id;
  ELSE
    a := NEW.artist_id;
  END IF;

  IF EXISTS (SELECT 1 FROM artist_mediums WHERE artist_id = a)
     AND NOT EXISTS (SELECT 1 FROM artist_mediums WHERE artist_id = a AND is_primary) THEN
    RAISE EXCEPTION 'artist % must have one main medium', a
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER artist_mediums_primary
  AFTER INSERT OR UPDATE OR DELETE ON artist_mediums
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_primary_medium();

/*
  Yearly subscription, kept in step with the payment provider (for example by
  webhooks). Only identifiers and dates are stored, never card details.
*/
CREATE TABLE subscriptions (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id                uuid NOT NULL REFERENCES artist_profiles (user_id) ON DELETE CASCADE,
  provider                 text NOT NULL,
  provider_customer_id     text NOT NULL,
  provider_subscription_id text NOT NULL,
  status                   subscription_status NOT NULL,
  amount_minor             integer NOT NULL CHECK (amount_minor >= 0),
  currency                 char(3) NOT NULL DEFAULT 'GBP' CHECK (currency ~ '^[A-Z]{3}$'),
  current_period_start     timestamptz NOT NULL,
  current_period_end       timestamptz NOT NULL,
  cancel_at_period_end     boolean NOT NULL DEFAULT false,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_subscription_id),
  CHECK (current_period_end > current_period_start)
);

CREATE UNIQUE INDEX subscriptions_one_live ON subscriptions (artist_id)
  WHERE status IN ('active', 'past_due');
CREATE INDEX subscriptions_artist_idx ON subscriptions (artist_id, current_period_end DESC);

CREATE TRIGGER subscriptions_updated BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

/* ------------------------------------------------------------------ */
/* Organisers                                                         */
/* ------------------------------------------------------------------ */

/*
  eligible_at is set by the app when the email is verified (verification time
  plus 72 hours). An organiser can only be approved by a person after that
  moment, which the approved_after_hold check enforces.
*/
CREATE TABLE organiser_profiles (
  user_id           uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  contact_name      text NOT NULL CHECK (char_length(contact_name) BETWEEN 1 AND 120),
  organisation_name text NOT NULL CHECK (char_length(organisation_name) BETWEEN 1 AND 160),
  website_url       text CHECK (website_url ~* '^https?://'),
  place_id          bigint NOT NULL REFERENCES places (id),
  location          geography(Point, 4326) NOT NULL,
  status            organiser_status NOT NULL DEFAULT 'pending_review',
  eligible_at       timestamptz,
  reviewed_by       uuid REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at       timestamptz,
  review_notes      text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT decided_has_reviewer_time
    CHECK (status = 'pending_review' OR reviewed_at IS NOT NULL),
  CONSTRAINT approved_after_hold
    CHECK (status <> 'approved'
           OR (eligible_at IS NOT NULL AND reviewed_at >= eligible_at))
);

CREATE INDEX organiser_profiles_location_idx ON organiser_profiles USING gist (location);
CREATE INDEX organiser_profiles_status_idx ON organiser_profiles (status);

/*
  A pending organiser cannot change their place, otherwise they could move
  the search centre around to get past the 150 km limit. A mistyped city is
  fixed by an admin, who sets: SET LOCAL advartist.allow_place_change = 'on';
*/
CREATE FUNCTION lock_pending_organiser_place() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'pending_review'
     AND NEW.place_id IS DISTINCT FROM OLD.place_id
     AND current_setting('advartist.allow_place_change', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'location cannot change while an organiser is pending review'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER organiser_profiles_lock_place BEFORE UPDATE ON organiser_profiles
  FOR EACH ROW EXECUTE FUNCTION lock_pending_organiser_place();
CREATE TRIGGER organiser_profiles_location BEFORE INSERT OR UPDATE ON organiser_profiles
  FOR EACH ROW EXECUTE FUNCTION set_location_from_place();
CREATE TRIGGER organiser_profiles_updated BEFORE UPDATE ON organiser_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

/* ------------------------------------------------------------------ */
/* Views the API should use                                           */
/* ------------------------------------------------------------------ */

/*
  Artists that can appear in search: listed, active, with a live subscription
  and a main medium. It exposes no email and only the city-level location.
  Negotiable artists are included, so budget filters should keep them (and
  show that the rate is negotiable) rather than drop them.
*/
CREATE VIEW searchable_artists AS
SELECT a.user_id, a.username, a.display_name, a.place_id, a.location,
       a.rate_type, a.rate_min, a.rate_max, a.rate_currency,
       a.travel_expenses, a.travel_radius_km
FROM artist_profiles a
JOIN users u ON u.id = a.user_id
WHERE a.is_listed
  AND u.status = 'active'
  AND u.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM subscriptions s
              WHERE s.artist_id = a.user_id
                AND s.status = 'active'
                AND s.current_period_end > now())
  AND EXISTS (SELECT 1 FROM artist_mediums m
              WHERE m.artist_id = a.user_id AND m.is_primary);

/*
  What each organiser may do. Pending organisers search only from their own
  location, within max_radius_km, and cannot contact artists. Approved
  organisers can search anywhere and contact artists.
*/
CREATE VIEW organiser_permissions AS
SELECT o.user_id,
       (u.status = 'active' AND u.deleted_at IS NULL
          AND o.status IN ('pending_review', 'approved')) AS can_search,
       (u.status = 'active' AND u.deleted_at IS NULL
          AND o.status = 'approved') AS can_contact,
       CASE WHEN o.status = 'approved' THEN NULL ELSE 150 END AS max_radius_km,
       (o.status <> 'approved') AS must_search_from_own_location
FROM organiser_profiles o
JOIN users u ON u.id = o.user_id;
