CREATE TABLE IF NOT EXISTS question_bank (
  id BIGSERIAL PRIMARY KEY,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  subject VARCHAR(100) NOT NULL,
  standard SMALLINT NOT NULL CHECK (standard BETWEEN 1 AND 8),
  question_type VARCHAR(30) NOT NULL CHECK (question_type IN ('multiple_choice', 'short_answer')),
  options JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(options) = 'array'),
  correct_answer TEXT NOT NULL,
  points SMALLINT NOT NULL DEFAULT 1 CHECK (points BETWEEN 1 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_question_bank_owner_subject_standard
  ON question_bank (created_by, subject, standard);
