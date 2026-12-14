/*
  Schema test for CI.
  Run against an empty database after loading the schema and seed files:
    psql -v ON_ERROR_STOP=1 -f db/tests/schema_test.sql
  It prints PASS or FAIL for each check and exits with an error if any check
  fails, which is what makes the GitHub Actions job go red.
*/
\set ON_ERROR_STOP on

CREATE TEMP TABLE results (name text, ok boolean);

/* Runs a statement that should succeed. */
CREATE FUNCTION pg_temp.expect_ok(label text, stmt text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO results VALUES (label, true);
  EXCEPTION WHEN others THEN
    INSERT INTO results VALUES (label || ' (' || SQLERRM || ')', false);
  END;
END $$;

/* Runs a statement that should be rejected by the database. */
CREATE FUNCTION pg_temp.expect_fail(label text, stmt text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO results VALUES (label, false);
  EXCEPTION WHEN others THEN
    INSERT INTO results VALUES (label, true);
  END;
END $$;

/* Records a yes/no condition. */
CREATE FUNCTION pg_temp.expect_true(label text, cond boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO results VALUES (label, COALESCE(cond, false));
END $$;

\o /dev/null

/* ---------- Structure ---------- */
SELECT pg_temp.expect_true('postgis extension installed',
  EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis'));
SELECT pg_temp.expect_true('citext extension installed',
  EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'citext'));

SELECT pg_temp.expect_true('table exists: ' || t,
  to_regclass('public.' || t) IS NOT NULL)
FROM unnest(ARRAY['places','users','auth_tokens','mediums','artist_profiles',
                  'artist_mediums','subscriptions','organiser_profiles','sessions']) AS t;
SELECT pg_temp.expect_true('view exists: ' || v,
  to_regclass('public.' || v) IS NOT NULL)
FROM unnest(ARRAY['searchable_artists','organiser_permissions']) AS v;

SELECT pg_temp.expect_true('mediums seed loaded', (SELECT count(*) FROM mediums) > 10);

/* ---------- Test data (fixed ids so the statements are readable) ---------- */
INSERT INTO places (id, name, country_code, geom) VALUES
  (1, 'Leeds', 'GB', ST_GeogFromText('SRID=4326;POINT(-1.5491 53.8008)')),
  (2, 'York',  'GB', ST_GeogFromText('SRID=4326;POINT(-1.0873 53.9600)'));

INSERT INTO users (id, email, password_hash, role, over_18_confirmed_at, terms_accepted_at, terms_version)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'Ann@Example.com', 'x', 'artist',    now(), now(), 'v1'),
  ('00000000-0000-0000-0000-000000000002', 'org@example.com', 'x', 'organiser', now(), now(), 'v1'),
  ('00000000-0000-0000-0000-000000000003', 'org2@example.com','x', 'organiser', now(), now(), 'v1'),
  ('00000000-0000-0000-0000-000000000004', 'bob@example.com', 'x', 'artist',    now(), now(), 'v1');

/* ---------- Users ---------- */
SELECT pg_temp.expect_fail('duplicate email, different case',
  $$INSERT INTO users (email,password_hash,role,over_18_confirmed_at,terms_accepted_at,terms_version)
    VALUES ('ANN@example.com','x','artist',now(),now(),'v1')$$);
SELECT pg_temp.expect_fail('badly formed email rejected',
  $$INSERT INTO users (email,password_hash,role,over_18_confirmed_at,terms_accepted_at,terms_version)
    VALUES ('not-an-email','x','artist',now(),now(),'v1')$$);
SELECT pg_temp.expect_fail('over-18 confirmation is required',
  $$INSERT INTO users (email,password_hash,role,terms_accepted_at,terms_version)
    VALUES ('a1@example.com','x','artist',now(),'v1')$$);
SELECT pg_temp.expect_fail('active account needs a verified email',
  $$INSERT INTO users (email,password_hash,role,status,over_18_confirmed_at,terms_accepted_at,terms_version)
    VALUES ('a2@example.com','x','artist','active',now(),now(),'v1')$$);
SELECT pg_temp.expect_true('new user defaults to pending_email',
  (SELECT status FROM users WHERE id = '00000000-0000-0000-0000-000000000001') = 'pending_email');

/* ---------- Artist profiles ---------- */
SELECT pg_temp.expect_ok('artist profile with negotiable rate',
  $$INSERT INTO artist_profiles (user_id, username, place_id, location)
    VALUES ('00000000-0000-0000-0000-000000000001','ann_art',1, ST_GeogFromText('SRID=4326;POINT(0 0)'))$$);
SELECT pg_temp.expect_true('artist location is set from the chosen place, not user input',
  (SELECT ST_Distance(location, (SELECT geom FROM places WHERE id = 1)) < 1
     FROM artist_profiles WHERE user_id = '00000000-0000-0000-0000-000000000001'));
SELECT pg_temp.expect_fail('duplicate username, different case',
  $$INSERT INTO artist_profiles (user_id, username, place_id, location)
    VALUES ('00000000-0000-0000-0000-000000000004','ANN_ART',1, ST_GeogFromText('SRID=4326;POINT(0 0)'))$$);
SELECT pg_temp.expect_fail('username with bad characters rejected',
  $$UPDATE artist_profiles SET username = 'Bad Name!' WHERE user_id = '00000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.expect_fail('fixed rate needs a minimum and currency',
  $$UPDATE artist_profiles SET rate_type = 'hourly' WHERE user_id = '00000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.expect_fail('rate maximum below minimum rejected',
  $$UPDATE artist_profiles SET rate_type='hourly', rate_min=50, rate_max=10, rate_currency='GBP'
    WHERE user_id = '00000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.expect_fail('rate figures need a currency',
  $$UPDATE artist_profiles SET rate_min = 10 WHERE user_id = '00000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.expect_ok('valid hourly rate accepted',
  $$UPDATE artist_profiles SET rate_type='hourly', rate_min=20, rate_max=40, rate_currency='GBP'
    WHERE user_id = '00000000-0000-0000-0000-000000000001'$$);

/* ---------- Mediums ---------- */
SELECT pg_temp.expect_ok('add a main medium',
  $$INSERT INTO artist_mediums (artist_id, medium_id, is_primary)
    SELECT '00000000-0000-0000-0000-000000000001', id, true FROM mediums WHERE name = 'Guitar'$$);
SELECT pg_temp.expect_fail('only one main medium per artist',
  $$INSERT INTO artist_mediums (artist_id, medium_id, is_primary)
    SELECT '00000000-0000-0000-0000-000000000001', id, true FROM mediums WHERE name = 'Drums'$$);
SELECT pg_temp.expect_fail('artist with mediums must have a main one',
  $sql$DO $do$ BEGIN
      DELETE FROM artist_mediums WHERE artist_id = '00000000-0000-0000-0000-000000000001';
      INSERT INTO artist_mediums (artist_id, medium_id, is_primary)
        SELECT '00000000-0000-0000-0000-000000000001', id, false FROM mediums WHERE name = 'Drums';
      SET CONSTRAINTS artist_mediums_primary IMMEDIATE;
    END $do$$sql$);
/* The failed block rolled back, so the main medium is still there. */
SELECT pg_temp.expect_true('main medium still present after rejected change',
  (SELECT count(*) FROM artist_mediums WHERE artist_id = '00000000-0000-0000-0000-000000000001' AND is_primary) = 1);

/* ---------- Subscriptions ---------- */
SELECT pg_temp.expect_ok('active subscription',
  $$INSERT INTO subscriptions (artist_id, provider, provider_customer_id, provider_subscription_id,
      status, amount_minor, current_period_start, current_period_end)
    VALUES ('00000000-0000-0000-0000-000000000001','test','c1','s1','active',1000,
      now() - interval '1 day', now() + interval '364 days')$$);
SELECT pg_temp.expect_fail('only one live subscription per artist',
  $$INSERT INTO subscriptions (artist_id, provider, provider_customer_id, provider_subscription_id,
      status, amount_minor, current_period_start, current_period_end)
    VALUES ('00000000-0000-0000-0000-000000000001','test','c1','s2','active',1000,
      now(), now() + interval '1 year')$$);
SELECT pg_temp.expect_fail('subscription period must end after it starts',
  $$INSERT INTO subscriptions (artist_id, provider, provider_customer_id, provider_subscription_id,
      status, amount_minor, current_period_start, current_period_end)
    VALUES ('00000000-0000-0000-0000-000000000001','test','c1','s3','cancelled',1000, now(), now())$$);
SELECT pg_temp.expect_fail('negative subscription amount rejected',
  $$INSERT INTO subscriptions (artist_id, provider, provider_customer_id, provider_subscription_id,
      status, amount_minor, current_period_start, current_period_end)
    VALUES ('00000000-0000-0000-0000-000000000001','test','c1','s4','cancelled',-1, now(), now() + interval '1 day')$$);

/* ---------- Search view ---------- */
SELECT pg_temp.expect_true('artist not searchable until the account is active',
  NOT EXISTS (SELECT 1 FROM searchable_artists WHERE user_id = '00000000-0000-0000-0000-000000000001'));
UPDATE users SET status = 'active', email_verified_at = now() WHERE id = '00000000-0000-0000-0000-000000000001';
SELECT pg_temp.expect_true('artist searchable with active account, live subscription and main medium',
  EXISTS (SELECT 1 FROM searchable_artists WHERE user_id = '00000000-0000-0000-0000-000000000001'));
UPDATE artist_profiles SET is_listed = false WHERE user_id = '00000000-0000-0000-0000-000000000001';
SELECT pg_temp.expect_true('unlisted artist is hidden from search',
  NOT EXISTS (SELECT 1 FROM searchable_artists WHERE user_id = '00000000-0000-0000-0000-000000000001'));

/* ---------- Organisers ---------- */
SELECT pg_temp.expect_ok('organiser profile starts pending review',
  $$INSERT INTO organiser_profiles (user_id, contact_name, organisation_name, place_id, location)
    VALUES ('00000000-0000-0000-0000-000000000002','Olly','Fest Ltd',1, ST_GeogFromText('SRID=4326;POINT(0 0)'))$$);
SELECT pg_temp.expect_fail('website must be http or https',
  $$INSERT INTO organiser_profiles (user_id, contact_name, organisation_name, website_url, place_id, location)
    VALUES ('00000000-0000-0000-0000-000000000003','Pat','Gigs Co','javascript:alert(1)',1, ST_GeogFromText('SRID=4326;POINT(0 0)'))$$);
SELECT pg_temp.expect_fail('cannot approve without the 72 hour hold date',
  $$UPDATE organiser_profiles SET status='approved', reviewed_at=now()
    WHERE user_id = '00000000-0000-0000-0000-000000000002'$$);
SELECT pg_temp.expect_fail('cannot approve before the hold has passed',
  $$UPDATE organiser_profiles SET status='approved', eligible_at=now()+interval '72 hours', reviewed_at=now()
    WHERE user_id = '00000000-0000-0000-0000-000000000002'$$);
SELECT pg_temp.expect_fail('a decision needs a review time',
  $$UPDATE organiser_profiles SET status='rejected' WHERE user_id = '00000000-0000-0000-0000-000000000002'$$);
SELECT pg_temp.expect_fail('pending organiser cannot change their place',
  $$UPDATE organiser_profiles SET place_id = 2 WHERE user_id = '00000000-0000-0000-0000-000000000002'$$);

UPDATE users SET status = 'active', email_verified_at = now() WHERE id = '00000000-0000-0000-0000-000000000002';
SELECT pg_temp.expect_true('pending organiser can search but not contact, within 150 km',
  (SELECT can_search AND NOT can_contact AND max_radius_km = 150 AND must_search_from_own_location
     FROM organiser_permissions WHERE user_id = '00000000-0000-0000-0000-000000000002'));
SELECT pg_temp.expect_ok('approve after the hold has passed',
  $$UPDATE organiser_profiles SET status='approved', eligible_at=now()-interval '1 hour', reviewed_at=now()
    WHERE user_id = '00000000-0000-0000-0000-000000000002'$$);
SELECT pg_temp.expect_true('approved organiser can contact with no radius limit',
  (SELECT can_contact AND max_radius_km IS NULL AND NOT must_search_from_own_location
     FROM organiser_permissions WHERE user_id = '00000000-0000-0000-0000-000000000002'));

/* ---------- Sessions ---------- */
SELECT pg_temp.expect_ok('create a login session',
  $$INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES ('00000000-0000-0000-0000-000000000001', '\\x0102030405', now() + interval '7 days')$$);
SELECT pg_temp.expect_fail('session token hash must be unique',
  $$INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES ('00000000-0000-0000-0000-000000000001', '\\x0102030405', now() + interval '7 days')$$);
SELECT pg_temp.expect_fail('session must expire after it was created',
  $$INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES ('00000000-0000-0000-0000-000000000001', '\\x0a0b0c', now() - interval '1 day')$$);
SELECT pg_temp.expect_fail('session needs a real user',
  $$INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES ('00000000-0000-0000-0000-0000000000ff', '\\x0d0e0f', now() + interval '7 days')$$);

/* ---------- Deletes ---------- */
SELECT pg_temp.expect_ok('deleting a user cascades to profile, mediums and sessions',
  $$DELETE FROM users WHERE id = '00000000-0000-0000-0000-000000000001'$$);
SELECT pg_temp.expect_true('no orphaned artist or session rows after delete',
  (SELECT count(*) FROM artist_profiles) = 0
  AND (SELECT count(*) FROM artist_mediums) = 0
  AND (SELECT count(*) FROM subscriptions) = 0
  AND (SELECT count(*) FROM sessions) = 0);

\o

/* ---------- Report ---------- */
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS result, name FROM results ORDER BY ok, name;
SELECT count(*) FILTER (WHERE ok) AS passed, count(*) FILTER (WHERE NOT ok) AS failed FROM results;

DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM results WHERE NOT ok;
  IF n > 0 THEN
    RAISE EXCEPTION 'Schema test failed: % check(s) did not pass', n;
  END IF;
END $$;
