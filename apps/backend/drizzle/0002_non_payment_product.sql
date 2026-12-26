-- QuickGig non-payment product completion: hiring, agreements, shift operations, attendance, reviews and moderation.
CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS reporting_instructions text,
  ADD COLUMN IF NOT EXISTS dress_code text,
  ADD COLUMN IF NOT EXISTS meals_provided boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS transport_provided boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS attendance_radius_meters integer NOT NULL DEFAULT 250 CHECK (attendance_radius_meters BETWEEN 50 AND 2000),
  ADD COLUMN IF NOT EXISTS location geography(Point,4326);

UPDATE jobs SET location = ST_SetSRID(ST_MakePoint(longitude, latitude),4326)::geography
WHERE location IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL;
CREATE INDEX IF NOT EXISTS jobs_location_gix ON jobs USING GIST(location);

ALTER TABLE worker_profiles
  ADD COLUMN IF NOT EXISTS full_name varchar(120),
  ADD COLUMN IF NOT EXISTS experience_years integer NOT NULL DEFAULT 0 CHECK (experience_years BETWEEN 0 AND 60),
  ADD COLUMN IF NOT EXISTS languages text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS profile_photo_key text,
  ADD COLUMN IF NOT EXISTS verification_status varchar(24) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE businesses
  ADD COLUMN IF NOT EXISTS phone varchar(16),
  ADD COLUMN IF NOT EXISTS email varchar(254),
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS category varchar(80),
  ADD COLUMN IF NOT EXISTS website varchar(255),
  ADD COLUMN IF NOT EXISTS logo_key text,
  ADD COLUMN IF NOT EXISTS verification_notes text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS worker_service_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  area_name varchar(120) NOT NULL,
  city varchar(80) NOT NULL DEFAULT 'Bengaluru',
  latitude double precision,
  longitude double precision,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(worker_user_id, city, area_name)
);
CREATE INDEX IF NOT EXISTS worker_service_areas_worker_idx ON worker_service_areas(worker_user_id);

CREATE TABLE IF NOT EXISTS job_agreement_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  worker_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agreement_version varchar(32) NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  ip_hash varchar(128),
  UNIQUE(job_id, worker_user_id)
);

CREATE TABLE IF NOT EXISTS shift_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  application_id uuid NOT NULL UNIQUE REFERENCES applications(id) ON DELETE CASCADE,
  worker_user_id uuid NOT NULL REFERENCES users(id),
  status varchar(24) NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','confirmed','in_progress','completed','cancelled','disputed')),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(job_id, worker_user_id)
);
CREATE INDEX IF NOT EXISTS shift_assignments_worker_idx ON shift_assignments(worker_user_id,status);
CREATE INDEX IF NOT EXISTS shift_assignments_job_idx ON shift_assignments(job_id,status);

CREATE TABLE IF NOT EXISTS shift_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL UNIQUE REFERENCES shift_assignments(id) ON DELETE CASCADE,
  check_in_at timestamptz,
  check_in_lat double precision,
  check_in_lng double precision,
  check_in_accuracy_m double precision,
  check_in_photo_key text,
  check_out_at timestamptz,
  check_out_lat double precision,
  check_out_lng double precision,
  check_out_accuracy_m double precision,
  check_out_photo_key text,
  approved_at timestamptz,
  approved_by uuid REFERENCES users(id),
  approved_minutes integer,
  exception_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (check_out_at IS NULL OR check_in_at IS NOT NULL),
  CHECK (check_out_at IS NULL OR check_out_at >= check_in_at)
);
CREATE INDEX IF NOT EXISTS shift_attendance_checkin_idx ON shift_attendance(check_in_at);

CREATE TABLE IF NOT EXISTS worker_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES shift_assignments(id) ON DELETE CASCADE,
  reviewer_user_id uuid NOT NULL REFERENCES users(id),
  worker_user_id uuid NOT NULL REFERENCES users(id),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags text[] NOT NULL DEFAULT '{}',
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(assignment_id, reviewer_user_id)
);
CREATE INDEX IF NOT EXISTS worker_reviews_worker_idx ON worker_reviews(worker_user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type varchar(48) NOT NULL,
  title varchar(160) NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id),
  action varchar(80) NOT NULL,
  entity_type varchar(48) NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON audit_logs(entity_type,entity_id,created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid REFERENCES users(id),
  subject_type varchar(32) NOT NULL CHECK(subject_type IN ('worker','business','job','attendance')),
  subject_id uuid NOT NULL,
  reason varchar(80) NOT NULL,
  description text,
  status varchar(24) NOT NULL DEFAULT 'open' CHECK(status IN ('open','under_review','resolved','dismissed')),
  resolution text,
  reviewed_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS moderation_cases_status_idx ON moderation_cases(status,created_at);

CREATE TABLE IF NOT EXISTS worker_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  available_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(end_time > start_time),
  UNIQUE(worker_user_id,available_date,start_time,end_time)
);
CREATE INDEX IF NOT EXISTS worker_availability_worker_date_idx ON worker_availability(worker_user_id,available_date);
