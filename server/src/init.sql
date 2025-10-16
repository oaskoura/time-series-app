CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Catalog of uploaded files/datasets
CREATE TABLE IF NOT EXISTS datasets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  filename TEXT NOT NULL,
  rows_ingested BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per (timestamp, source filename, metric name, numeric value)
CREATE TABLE IF NOT EXISTS measurements (
  id BIGSERIAL PRIMARY KEY,

  -- Note: a row belongs to the dataset that first inserted it.
  -- With global de-dup, later datasets that contain the same row
  -- will not insert another copy.
  dataset_id UUID NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,

  ts TIMESTAMPTZ NOT NULL,
  source TEXT NOT NULL,             -- e.g. file_a.csv
  measure TEXT NOT NULL,            -- e.g. 'measure_a' (column name)
  float_value DOUBLE PRECISION NULL -- parsed numeric value (NULL if not numeric)
);

-- Helpful indexes for reads
CREATE INDEX IF NOT EXISTS idx_measurements_dataset_ts
  ON measurements (dataset_id);

-- Global de-dup:
-- Prevent duplicate rows across all datasets.
-- A measurement is unique by its (ts, measure, float_value, source),
-- regardless of which dataset tried to insert it.
CREATE UNIQUE INDEX IF NOT EXISTS ux_measurements_global_dedup
  ON measurements (ts, measure, float_value, source);
