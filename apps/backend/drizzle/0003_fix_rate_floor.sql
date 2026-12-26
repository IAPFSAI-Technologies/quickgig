-- Fix rate floor: align the DB-level CHECK with the application-layer minimum.
-- 0001_initial.sql set CHECK(hourly_rate_paise >= 5000) but the enforced
-- minimum is MIN_CUSTOMER_HOURLY_RATE_PAISE = 11000 paise (₹110/hr).
-- A direct DB insert could bypass the application-layer floor; this migration
-- closes that gap so both layers agree.
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_hourly_rate_paise_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_hourly_rate_paise_check CHECK (hourly_rate_paise >= 11000);
