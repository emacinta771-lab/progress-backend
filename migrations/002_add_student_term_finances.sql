-- Persist fees and payments independently for each student, academic year, and term.
CREATE TABLE IF NOT EXISTS student_term_finances (
  id BIGSERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year VARCHAR(50) NOT NULL,
  term SMALLINT NOT NULL CHECK (term BETWEEN 1 AND 3),
  total_fees NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_fees >= 0),
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  outstanding_balance NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (outstanding_balance >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, academic_year, term)
);

CREATE INDEX IF NOT EXISTS idx_student_term_finances_term
  ON student_term_finances (academic_year, term);

-- Seed term-specific history where existing payment records identify a term.
INSERT INTO student_term_finances (
  student_id, academic_year, term, total_fees, amount_paid, outstanding_balance
)
SELECT
  s.id,
  COALESCE(NULLIF(BTRIM(s.academic_year), ''), TO_CHAR(CURRENT_DATE, 'YYYY')),
  CASE p.payment_period
    WHEN 'Term 1' THEN 1
    WHEN 'Term 2' THEN 2
    WHEN 'Term 3' THEN 3
  END,
  GREATEST(COALESCE(s.total_fees, 0), 0),
  SUM(p.amount),
  GREATEST(COALESCE(s.total_fees, 0) - SUM(p.amount), 0)
FROM students s
JOIN payments p ON p.student_id = s.id
WHERE p.payment_period IN ('Term 1', 'Term 2', 'Term 3')
GROUP BY s.id, s.academic_year, s.total_fees, p.payment_period
ON CONFLICT (student_id, academic_year, term) DO NOTHING;
