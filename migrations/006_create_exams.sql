CREATE TABLE IF NOT EXISTS exams (
  id BIGSERIAL PRIMARY KEY,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  subject VARCHAR(100) NOT NULL,
  standard SMALLINT NOT NULL CHECK (standard BETWEEN 1 AND 8),
  term VARCHAR(10) NOT NULL CHECK (term IN ('Term 1', 'Term 2', 'Term 3')),
  academic_year VARCHAR(20) NOT NULL,
  exam_date DATE,
  questions JSONB NOT NULL CHECK (jsonb_typeof(questions) = 'array'),
  total_points INTEGER NOT NULL CHECK (total_points > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exams_owner_created
  ON exams (created_by, created_at DESC);
