/*
  Database schema, early draft v0 (project name still being decided).

  Scope of this draft:
    - one users table for login details (artists, organisers, admins)
    - artist_profiles and organiser_profiles for role-specific details
    - open tags (the "medium" idea), with a main tag per artist
    - preferred tags per organiser

  Left out on purpose for now: subscriptions, messaging, radius search
  (PostGIS), organiser approval and the 72 hour hold. See v1 for those.

  Requires PostgreSQL 13 or later (gen_random_uuid is built in) and the
  citext extension (included with the standard contrib package).
*/

CREATE EXTENSION IF NOT EXISTS citext;

/* Types */

CREATE TYPE user_role AS ENUM ('artist', 'organiser', 'admin');

/* New tags typed by users start as 'pending' until an admin approves them. */
CREATE TYPE tag_status AS ENUM ('pending', 'approved', 'rejected');

/* Shared trigger: keep updated_at current. */

CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

/* Users: login details shared by every account type. */

CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role              user_role   NOT NULL,
  email             citext      NOT NULL UNIQUE,
  username          citext      NOT NULL UNIQUE,
  password_hash     text        NOT NULL,   /* store an argon2id or bcrypt hash, never the password */
  email_verified_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  /* Lets profile tables prove they point at a user of the right role. */
  CONSTRAINT users_id_role_key UNIQUE (id, role),
  CONSTRAINT users_email_format CHECK (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  CONSTRAINT users_email_length CHECK (length(email) <= 254),
  CONSTRAINT users_username_format CHECK (username ~ '^[a-z0-9_]{3,30}$')
);

CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

/* Artist profiles. */

CREATE TABLE artist_profiles (
  user_id       uuid PRIMARY KEY,
  role          user_role NOT NULL DEFAULT 'artist',
  name          text      NOT NULL,
  date_of_birth date      NOT NULL,
  group_name    text,
  city          text      NOT NULL,
  country       char(2)   NOT NULL,         /* ISO 3166-1 alpha-2, for example GB */
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT artist_profiles_role_check CHECK (role = 'artist'),
  CONSTRAINT artist_profiles_user_fk FOREIGN KEY (user_id, role)
    REFERENCES users (id, role) ON DELETE CASCADE,
  CONSTRAINT artist_profiles_name_check CHECK (btrim(name) <> '' AND length(name) <= 100),
  CONSTRAINT artist_profiles_group_check CHECK (group_name IS NULL OR (btrim(group_name) <> '' AND length(group_name) <= 100)),
  CONSTRAINT artist_profiles_city_check CHECK (btrim(city) <> '' AND length(city) <= 100),
  CONSTRAINT artist_profiles_country_check CHECK (country ~ '^[A-Z]{2}$')
);

CREATE TRIGGER artist_profiles_updated_at BEFORE UPDATE ON artist_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

/*
  The site is 18+. A CHECK constraint cannot use today's date safely, so a
  trigger enforces it. The date is also checked for being sensible.
*/
CREATE FUNCTION check_artist_adult() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.date_of_birth < DATE '1900-01-01' OR NEW.date_of_birth > CURRENT_DATE THEN
    RAISE EXCEPTION 'date_of_birth is not a valid date';
  END IF;
  IF NEW.date_of_birth > (CURRENT_DATE - INTERVAL '18 years')::date THEN
    RAISE EXCEPTION 'artists must be 18 or over';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER artist_profiles_adult
  BEFORE INSERT OR UPDATE OF date_of_birth ON artist_profiles
  FOR EACH ROW EXECUTE FUNCTION check_artist_adult();

/* Organiser profiles. */

CREATE TABLE organiser_profiles (
  user_id        uuid PRIMARY KEY,
  role           user_role NOT NULL DEFAULT 'organiser',
  organiser_name text      NOT NULL,        /* organisation, business or event name */
  affiliations   text,                      /* free text for now, for example "Plymouth Arts Centre" */
  city           text,
  country        char(2),
  website        text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT organiser_profiles_role_check CHECK (role = 'organiser'),
  CONSTRAINT organiser_profiles_user_fk FOREIGN KEY (user_id, role)
    REFERENCES users (id, role) ON DELETE CASCADE,
  CONSTRAINT organiser_profiles_name_check CHECK (btrim(organiser_name) <> '' AND length(organiser_name) <= 150),
  CONSTRAINT organiser_profiles_affiliations_check CHECK (affiliations IS NULL OR length(affiliations) <= 500),
  /* Location is optional, but if given it must be complete. */
  CONSTRAINT organiser_profiles_location_check CHECK (
    (city IS NULL AND country IS NULL)
    OR (city IS NOT NULL AND country IS NOT NULL
        AND btrim(city) <> '' AND length(city) <= 100 AND country ~ '^[A-Z]{2}$')
  ),
  CONSTRAINT organiser_profiles_website_check CHECK (
    website IS NULL OR (website ~* '^https?://[^[:space:]]+$' AND length(website) <= 500)
  )
);

CREATE TRIGGER organiser_profiles_updated_at BEFORE UPDATE ON organiser_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

/*
  Tags: the open "medium" idea. Anything from "Poetry" to "Cello" to
  "Wedding string quartet". The app turns what a user types into a slug
  (lower case, hyphens) so "Hip Hop", "hip-hop" and "hip hop" are one tag.
  Only 'approved' tags should appear in search suggestions.
*/

CREATE TABLE tags (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       citext     NOT NULL,
  slug       text       NOT NULL UNIQUE,
  status     tag_status NOT NULL DEFAULT 'pending',
  created_by uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT tags_name_check CHECK (btrim(name) <> '' AND length(name) <= 50),
  CONSTRAINT tags_slug_check CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

/* Artists can have many tags, with exactly one marked as their main one. */

CREATE TABLE artist_tags (
  artist_id  uuid    NOT NULL REFERENCES artist_profiles (user_id) ON DELETE CASCADE,
  tag_id     uuid    NOT NULL REFERENCES tags (id) ON DELETE RESTRICT,
  is_primary boolean NOT NULL DEFAULT false,
  PRIMARY KEY (artist_id, tag_id)
);

CREATE INDEX artist_tags_tag_idx ON artist_tags (tag_id);

/* At most one main tag per artist. */
CREATE UNIQUE INDEX artist_tags_one_primary_idx ON artist_tags (artist_id) WHERE is_primary;

/*
  Every artist must end up with exactly one main tag. This is checked at
  the end of the transaction (DEFERRABLE INITIALLY DEFERRED), so the app can
  create the profile and its tags in one go.
*/
CREATE FUNCTION check_artist_has_primary_tag() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target uuid;
BEGIN
  IF TG_TABLE_NAME = 'artist_profiles' THEN
    target := COALESCE(NEW.user_id, OLD.user_id);
  ELSE
    target := COALESCE(NEW.artist_id, OLD.artist_id);
  END IF;

  /* Nothing to check if the artist was deleted. */
  IF NOT EXISTS (SELECT 1 FROM artist_profiles WHERE user_id = target) THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM artist_tags WHERE artist_id = target AND is_primary) THEN
    RAISE EXCEPTION 'artist % must have a main tag', target;
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER artist_profiles_need_primary_tag
  AFTER INSERT ON artist_profiles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_artist_has_primary_tag();

CREATE CONSTRAINT TRIGGER artist_tags_need_primary_tag
  AFTER UPDATE OR DELETE ON artist_tags
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_artist_has_primary_tag();

/* The kinds of creative an organiser is looking for. */

CREATE TABLE organiser_preferred_tags (
  organiser_id uuid NOT NULL REFERENCES organiser_profiles (user_id) ON DELETE CASCADE,
  tag_id       uuid NOT NULL REFERENCES tags (id) ON DELETE RESTRICT,
  PRIMARY KEY (organiser_id, tag_id)
);

CREATE INDEX organiser_preferred_tags_tag_idx ON organiser_preferred_tags (tag_id);
