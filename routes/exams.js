const express = require('express');
const pool = require('../config/database');
const { verifyToken, checkRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken, checkRole('teacher'));

const TERM_OPTIONS = ['Term 1', 'Term 2', 'Term 3'];

const validateExam = (body) => {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const standard = Number(body.standard);
  const term = body.term;
  const academicYear = typeof body.academic_year === 'string' ? body.academic_year.trim() : '';
  const examDate = body.exam_date || null;
  const questionIds = Array.isArray(body.question_ids)
    ? body.question_ids.map(Number)
    : [];

  if (!title || title.length > 200 || !subject || subject.length > 100) {
    return { error: 'Enter an exam title and subject.' };
  }
  if (!Number.isInteger(standard) || standard < 1 || standard > 8) {
    return { error: 'Choose a standard from 1 to 8.' };
  }
  if (!TERM_OPTIONS.includes(term) || !academicYear || academicYear.length > 20) {
    return { error: 'Choose a valid term and academic year.' };
  }
  if (examDate && (typeof examDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(examDate) || Number.isNaN(Date.parse(`${examDate}T00:00:00Z`)))) {
    return { error: 'Enter a valid exam date.' };
  }
  if (
    questionIds.length === 0
    || questionIds.length > 100
    || questionIds.some((id) => !Number.isSafeInteger(id) || id < 1)
    || new Set(questionIds).size !== questionIds.length
  ) {
    return { error: 'Select between 1 and 100 unique questions.' };
  }

  return {
    value: {
      title,
      subject,
      standard,
      term,
      academic_year: academicYear,
      exam_date: examDate,
      question_ids: questionIds,
    },
  };
};

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, title, subject, standard, term, academic_year, exam_date,
              questions, total_points, status, created_at
       FROM exams
       WHERE created_by = $1
       ORDER BY created_at DESC, id DESC`,
      [req.user.id]
    );
    return res.json({ success: true, exams: result.rows });
  } catch (error) {
    console.error('Error fetching exams:', error);
    return res.status(500).json({ success: false, error: 'Failed to load exams.' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, title, subject, standard, term, academic_year, exam_date,
              questions, total_points, status, created_at
       FROM exams
       WHERE id = $1 AND created_by = $2`,
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Exam not found.' });
    }
    return res.json({ success: true, exam: result.rows[0] });
  } catch (error) {
    console.error('Error fetching exam:', error);
    return res.status(500).json({ success: false, error: 'Failed to load exam.' });
  }
});

router.post('/', async (req, res) => {
  const validated = validateExam(req.body);
  if (validated.error) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  try {
    const exam = validated.value;
    const questionsResult = await pool.query(
      `SELECT id, question_text, subject, standard, question_type, options,
              correct_answer, points
       FROM question_bank
       WHERE (created_by = $1 OR is_shared = TRUE) AND id = ANY($2::BIGINT[])`,
      [req.user.id, exam.question_ids]
    );
    if (questionsResult.rows.length !== exam.question_ids.length) {
      return res.status(400).json({ success: false, error: 'One or more selected questions are unavailable.' });
    }

    const questionsById = new Map(questionsResult.rows.map((question) => [String(question.id), question]));
    const questions = exam.question_ids.map((id) => questionsById.get(String(id)));
    if (questions.some((question) => question.subject !== exam.subject || Number(question.standard) !== exam.standard)) {
      return res.status(400).json({ success: false, error: 'All exam questions must match its subject and standard.' });
    }

    const totalPoints = questions.reduce((total, question) => total + Number(question.points), 0);
    const result = await pool.query(
      `INSERT INTO exams
         (created_by, title, subject, standard, term, academic_year, exam_date, questions, total_points)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, title, subject, standard, term, academic_year, exam_date,
                 questions, total_points, status, created_at`,
      [
        req.user.id,
        exam.title,
        exam.subject,
        exam.standard,
        exam.term,
        exam.academic_year,
        exam.exam_date,
        JSON.stringify(questions),
        totalPoints,
      ]
    );
    return res.status(201).json({ success: true, exam: result.rows[0] });
  } catch (error) {
    console.error('Error creating exam:', error);
    return res.status(500).json({ success: false, error: 'Failed to create exam.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM exams WHERE id = $1 AND created_by = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Exam not found.' });
    }
    return res.json({ success: true, id: result.rows[0].id });
  } catch (error) {
    console.error('Error deleting exam:', error);
    return res.status(500).json({ success: false, error: 'Failed to delete exam.' });
  }
});

module.exports = router;
