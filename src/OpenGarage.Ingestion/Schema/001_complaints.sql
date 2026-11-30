-- NHTSA owner complaints (FLAT_CMPL). Idempotent: safe to run on every load.
-- Source field meanings: docs/data-sources.md and the CMPL.txt data dictionary.

CREATE TABLE IF NOT EXISTS complaint (
    cmplid         bigint PRIMARY KEY,
    odino          bigint,
    mfr_name       text,
    make           text,
    model          text,
    model_year     int,
    crash          boolean,
    fire           boolean,
    incident_date  date,
    injured        int,
    deaths         int,
    component      text,
    state          text,
    received_date  date,
    miles          int,
    occurrences    int,
    description    text,
    loaded_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS complaint_vehicle_idx ON complaint (make, model, model_year);
CREATE INDEX IF NOT EXISTS complaint_component_idx ON complaint (component);
