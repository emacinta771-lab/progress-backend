CREATE TABLE IF NOT EXISTS fee_structures (
  id BIGSERIAL PRIMARY KEY,
  standard INTEGER NOT NULL CHECK (standard BETWEEN 1 AND 8),
  term VARCHAR(10) NOT NULL CHECK (term IN ('Term 1', 'Term 2', 'Term 3')),
  academic_year VARCHAR(50) NOT NULL,
  tuition_fee NUMERIC(12, 2) NOT NULL CHECK (tuition_fee >= 0),
  development_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (development_fee >= 0),
  activity_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (activity_fee >= 0),
  uniform_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (uniform_fee >= 0),
  textbook_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (textbook_fee >= 0),
  other_fees NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (other_fees >= 0),
  total_fees NUMERIC(12, 2) NOT NULL CHECK (total_fees >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (standard, term, academic_year)
);

CREATE INDEX IF NOT EXISTS idx_fee_structures_term_year
  ON fee_structures (term, academic_year);
