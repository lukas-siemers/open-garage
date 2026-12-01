-- Vehicle catalog for the make / model / year pickers. Idempotent: safe to run on every load.
--
-- A materialized view is a saved query result: Postgres stores the rows like a table, so the
-- pickers don't scan millions of complaints. It is rebuilt with REFRESH MATERIALIZED VIEW after
-- each load (ComplaintLoader does this, or run the 'build-vehicles' ingestion command).
--
-- Built from the complaints themselves, so every vehicle offered in the UI has data, and names
-- match the complaint table exactly (NHTSA's own spelling, e.g. "F-150", "CR-V").

CREATE MATERIALIZED VIEW IF NOT EXISTS vehicle AS
SELECT
    make,
    model,
    model_year,
    count(DISTINCT odino)::int AS complaints
FROM complaint
WHERE make IS NOT NULL AND model IS NOT NULL AND model_year IS NOT NULL
GROUP BY make, model, model_year;

-- One row per vehicle.
CREATE UNIQUE INDEX IF NOT EXISTS vehicle_pk ON vehicle (make, model, model_year);

-- The pickers go year -> make -> model, so look up by year, then year + make.
CREATE INDEX IF NOT EXISTS vehicle_year_make_idx ON vehicle (model_year, make);
