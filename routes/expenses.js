const express = require('express');
const pool = require('../config/database');
const { verifyToken, checkRole } = require('../middleware/auth');
const { normalizeExpenseData } = require('../utils/expenseData');

const router = express.Router();

router.use(verifyToken, checkRole('admin', 'accountant'));

router.get('/summary', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT COUNT(*) AS expense_count,
              COALESCE(SUM(amount), 0) AS total_amount
       FROM expenses`
    );
    res.json({ success: true, summary: result.rows[0] });
  } catch (error) {
    console.error('Error fetching expense summary:', error);
    res.status(500).json({ success: false, error: 'Unable to load expense summary.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT e.id, e.expense_date, e.category, e.description, e.amount,
              e.payment_method, e.reference, e.recorded_by, e.created_at, e.updated_at,
              COALESCE(
                NULLIF(CONCAT_WS(' ', NULLIF(BTRIM(u.first_name), ''), NULLIF(BTRIM(u.last_name), '')), ''),
                u.username
              ) AS recorded_by_name
       FROM expenses e
       LEFT JOIN users u ON u.id = e.recorded_by
       ORDER BY e.expense_date DESC, e.created_at DESC, e.id DESC`
    );
    res.json({ success: true, expenses: result.rows });
  } catch (error) {
    console.error('Error fetching expenses:', error);
    res.status(500).json({ success: false, error: 'Unable to load expenses.' });
  }
});

router.post('/', async (req, res) => {
  const normalized = normalizeExpenseData(req.body);
  if (normalized.error) {
    return res.status(400).json({ success: false, error: normalized.error });
  }

  const { category, description, expense_date, amount, payment_method, reference } = normalized.data;
  try {
    const result = await pool.query(
      `INSERT INTO expenses
         (expense_date, category, description, amount, payment_method, reference, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, expense_date, category, description, amount, payment_method,
                 reference, recorded_by, created_at, updated_at`,
      [expense_date, category, description, amount, payment_method, reference, req.user.id]
    );
    res.status(201).json({ success: true, expense: result.rows[0] });
  } catch (error) {
    console.error('Error creating expense:', error);
    res.status(500).json({ success: false, error: 'Unable to record expense.' });
  }
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ success: false, error: 'A valid expense ID is required.' });
  }

  const normalized = normalizeExpenseData(req.body);
  if (normalized.error) {
    return res.status(400).json({ success: false, error: normalized.error });
  }

  const { category, description, expense_date, amount, payment_method, reference } = normalized.data;
  try {
    const result = await pool.query(
      `UPDATE expenses
       SET expense_date = $1, category = $2, description = $3, amount = $4,
           payment_method = $5, reference = $6, updated_at = NOW()
       WHERE id = $7
       RETURNING id, expense_date, category, description, amount, payment_method,
                 reference, recorded_by, created_at, updated_at`,
      [expense_date, category, description, amount, payment_method, reference, id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }
    res.json({ success: true, expense: result.rows[0] });
  } catch (error) {
    console.error('Error updating expense:', error);
    res.status(500).json({ success: false, error: 'Unable to update expense.' });
  }
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ success: false, error: 'A valid expense ID is required.' });
  }

  try {
    const result = await pool.query('DELETE FROM expenses WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }
    res.json({ success: true, message: 'Expense deleted successfully.' });
  } catch (error) {
    console.error('Error deleting expense:', error);
    res.status(500).json({ success: false, error: 'Unable to delete expense.' });
  }
});

module.exports = router;
