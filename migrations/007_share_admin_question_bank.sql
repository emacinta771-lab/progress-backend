ALTER TABLE question_bank
  ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_question_bank_shared_subject_standard
  ON question_bank (subject, standard)
  WHERE is_shared = TRUE;
