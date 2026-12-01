-- Full-text search over complaint descriptions, used to rank complaints by relevance.
-- Idempotent: safe to run on every load.
--
-- A tsvector is the text in searchable form: lower-cased, stop words ("the", "and") dropped and
-- words reduced to their stem, so "starting", "starts" and "started" all match "start".
-- GENERATED ... STORED keeps it in sync with the description automatically.
--
-- Note: adding the column to an existing table computes it for every row once, which can take
-- a few minutes on the full NHTSA file.
ALTER TABLE complaint ADD COLUMN IF NOT EXISTS search tsvector
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(description, ''))) STORED;

-- GIN is the index type for "which rows contain these words" lookups on tsvectors.
CREATE INDEX IF NOT EXISTS complaint_search_idx ON complaint USING gin (search);
