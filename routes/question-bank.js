const express = require('express');
const pool = require('../config/database');
const { verifyToken, checkRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

const validateQuestion = (body) => {
  const questionText = typeof body.question_text === 'string' ? body.question_text.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const standard = Number(body.standard);
  const questionType = body.question_type;
  const correctAnswer = typeof body.correct_answer === 'string' ? body.correct_answer.trim() : '';
  const points = Number(body.points);

  if (!questionText || questionText.length > 5000 || !subject || !Number.isInteger(standard) || standard < 1 || standard > 8) {
    return { error: 'Question text (up to 5,000 characters), subject, and a standard from 1 to 8 are required.' };
  }
  if (!['multiple_choice', 'short_answer'].includes(questionType)) {
    return { error: 'Choose a supported question type.' };
  }
  if (!Number.isInteger(points) || points < 1 || points > 100) {
    return { error: 'Points must be a whole number from 1 to 100.' };
  }
  let options = [];
  if (questionType === 'multiple_choice') {
    if (!Array.isArray(body.options)) {
      return { error: 'Multiple-choice questions require answer options.' };
    }
    options = body.options
      .filter((option) => typeof option === 'string')
      .map((option) => option.trim())
      .filter(Boolean);
    if (options.length < 2 || options.length > 6) {
      return { error: 'Provide between 2 and 6 answer options.' };
    }
    if (correctAnswer && !options.includes(correctAnswer)) {
      return { error: 'The correct answer must match one of the answer options.' };
    }
  }

  return {
    value: {
      question_text: questionText,
      subject,
      standard,
      question_type: questionType,
      options,
      correct_answer: correctAnswer,
      points,
    },
  };
};

router.get('/', async (req, res) => {
  if (!['admin', 'teacher'].includes(req.user.role)) {
    return res.status(403).json({ success: false, error: 'You do not have permission to access the question bank.' });
  }

  try {
    const ownerFilter = req.user.role === 'admin'
      ? 'is_shared = TRUE'
      : '(created_by = $1 OR is_shared = TRUE)';
    const result = await pool.query(
      `SELECT id, question_text, subject, standard, question_type, options,
              correct_answer, points, is_shared, created_at, updated_at
       FROM question_bank
       WHERE ${ownerFilter}
       ORDER BY updated_at DESC, id DESC`,
      req.user.role === 'admin' ? [] : [req.user.id]
    );
    return res.json({ success: true, questions: result.rows });
  } catch (error) {
    console.error('Error fetching question bank:', error);
    return res.status(500).json({ success: false, error: 'Failed to load questions.' });
  }
});

router.post('/import', checkRole('admin'), async (req, res) => {
  if (!Array.isArray(req.body?.questions) || req.body.questions.length === 0 || req.body.questions.length > 100) {
    return res.status(400).json({ success: false, error: 'Import between 1 and 100 questions at a time.' });
  }

  const questions = [];
  for (const question of req.body.questions) {
    const validated = validateQuestion(question);
    if (validated.error) {
      return res.status(400).json({ success: false, error: validated.error });
    }
    questions.push(validated.value);
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const createdQuestions = [];

    for (const question of questions) {
      const result = await client.query(
        `INSERT INTO question_bank
           (created_by, question_text, subject, standard, question_type, options, correct_answer, points, is_shared)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
         RETURNING id, question_text, subject, standard, question_type, options,
                   correct_answer, points, is_shared, created_at, updated_at`,
        [
          req.user.id,
          question.question_text,
          question.subject,
          question.standard,
          question.question_type,
          JSON.stringify(question.options),
          question.correct_answer,
          question.points,
        ]
      );
      createdQuestions.push(result.rows[0]);
    }

    await client.query('COMMIT');
    transactionStarted = false;
    return res.status(201).json({ success: true, questions: createdQuestions });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Error rolling back question import:', rollbackError);
      }
    }
    console.error('Error importing questions:', error);
    return res.status(500).json({ success: false, error: 'Failed to import questions.' });
  } finally {
    if (client) client.release();
  }
});

router.post('/', checkRole('teacher'), async (req, res) => {
  const validated = validateQuestion(req.body);
  if (validated.error) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  try {
    const question = validated.value;
    const result = await pool.query(
      `INSERT INTO question_bank
         (created_by, question_text, subject, standard, question_type, options, correct_answer, points)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, question_text, subject, standard, question_type, options,
                 correct_answer, points, created_at, updated_at`,
      [
        req.user.id,
        question.question_text,
        question.subject,
        question.standard,
        question.question_type,
        JSON.stringify(question.options),
        question.correct_answer,
        question.points,
      ]
    );
    return res.status(201).json({ success: true, question: result.rows[0] });
  } catch (error) {
    console.error('Error creating question:', error);
    return res.status(500).json({ success: false, error: 'Failed to save question.' });
  }
});

router.put('/:id', checkRole('admin', 'teacher'), async (req, res) => {
  const validated = validateQuestion(req.body);
  if (validated.error) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  try {
    const question = validated.value;
    const result = await pool.query(
      `UPDATE question_bank
       SET question_text = $1, subject = $2, standard = $3, question_type = $4,
           options = $5, correct_answer = $6, points = $7, updated_at = NOW()
       WHERE id = $8
         AND ((created_by = $9 AND is_shared = FALSE) OR ($10 = 'admin' AND is_shared = TRUE))
       RETURNING id, question_text, subject, standard, question_type, options,
                 correct_answer, points, is_shared, created_at, updated_at`,
      [
        question.question_text,
        question.subject,
        question.standard,
        question.question_type,
        JSON.stringify(question.options),
        question.correct_answer,
        question.points,
        req.params.id,
        req.user.id,
        req.user.role,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Question not found.' });
    }
    return res.json({ success: true, question: result.rows[0] });
  } catch (error) {
    console.error('Error updating question:', error);
    return res.status(500).json({ success: false, error: 'Failed to update question.' });
  }
});

router.delete('/:id', checkRole('admin', 'teacher'), async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM question_bank
       WHERE id = $1
         AND ((created_by = $2 AND is_shared = FALSE) OR ($3 = 'admin' AND is_shared = TRUE))
       RETURNING id`,
      [req.params.id, req.user.id, req.user.role]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Question not found.' });
    }
    return res.json({ success: true, id: result.rows[0].id });
  } catch (error) {
    console.error('Error deleting question:', error);
    return res.status(500).json({ success: false, error: 'Failed to delete question.' });
  }
});

module.exports = router;
