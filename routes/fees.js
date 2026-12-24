const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const { verifyToken, checkRole } = require('../middleware/auth');
const { normalizeFeeStructure, syncStudentsForFeeStructure, syncAllFeeStructures } = require('../utils/feeStructures');

router.use(verifyToken, checkRole('admin', 'accountant'));

router.get('/', async (req, res) => {
  try {
    await syncAllFeeStructures(pool);
    const result = await pool.query(
      `SELECT id, standard, term, academic_year, tuition_fee, development_fee,
              activity_fee, uniform_fee, textbook_fee, other_fees, total_fees,
              is_active, created_at, updated_at
       FROM fee_structures
       ORDER BY standard, term, academic_year`
    );
    res.json({ success: true, fee_structure: result.rows });
  } catch (error) {
    console.error('Error fetching fee structures:', error);
    res.status(500).json({ success: false, error: 'Unable to load fee structures' });
  }
});

router.post('/sync', async (req, res) => {
  try {
    await syncAllFeeStructures(pool);
    res.json({
      success: true,
      message: 'Fee structures synchronized for all matching learners'
    });
  } catch (error) {
    console.error('Error synchronizing fee structures:', error);
    res.status(500).json({
      success: false,
      error: 'Unable to synchronize fee structures'
    });
  }
});

router.get('/:standard', async (req, res) => {
  const standard = Number(req.params.standard);
  if (!Number.isInteger(standard) || standard < 1 || standard > 8) {
    return res.status(400).json({ success: false, error: 'Standard must be an integer from 1 to 8' });
  }

  try {
    const result = await pool.query(
      `SELECT id, standard, term, academic_year, tuition_fee, development_fee,
              activity_fee, uniform_fee, textbook_fee, other_fees, total_fees,
              is_active, created_at, updated_at
       FROM fee_structures
       WHERE standard = $1
       ORDER BY term, academic_year`,
      [standard]
    );
    res.json({ success: true, fee_structure: result.rows });
  } catch (error) {
    console.error('Error fetching fee structure by standard:', error);
    res.status(500).json({ success: false, error: 'Unable to load fee structures' });
  }
});

router.post('/', async (req, res) => {
  const normalized = normalizeFeeStructure(req.body || {});
  if (normalized.error) {
    return res.status(400).json({ success: false, error: normalized.error });
  }

  const { standard, term, academic_year, tuition_fee, development_fee, activity_fee,
    uniform_fee, textbook_fee, other_fees, total_fees } = normalized.data;
  try {
    const result = await pool.query(
      `INSERT INTO fee_structures
         (standard, term, academic_year, tuition_fee, development_fee, activity_fee,
          uniform_fee, textbook_fee, other_fees, total_fees)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [standard, term, academic_year, tuition_fee, development_fee, activity_fee,
        uniform_fee, textbook_fee, other_fees, total_fees]
    );
    await syncStudentsForFeeStructure(pool, result.rows[0]);
    res.status(201).json({ success: true, fee_structure: result.rows[0] });
  } catch (error) {
    console.error('Error creating fee structure:', error);
    if (error.code === '23505') {
      return res.status(409).json({ success: false, error: 'A fee structure already exists for this standard, term, and academic year' });
    }
    res.status(500).json({ success: false, error: 'Unable to create fee structure' });
  }
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ success: false, error: 'A valid fee structure ID is required' });
  }

  const normalized = normalizeFeeStructure(req.body || {});
  if (normalized.error) {
    return res.status(400).json({ success: false, error: normalized.error });
  }

  const { standard, term, academic_year, tuition_fee, development_fee, activity_fee,
    uniform_fee, textbook_fee, other_fees, total_fees } = normalized.data;
  try {
    const result = await pool.query(
      `UPDATE fee_structures
       SET standard = $1, term = $2, academic_year = $3, tuition_fee = $4,
           development_fee = $5, activity_fee = $6, uniform_fee = $7,
           textbook_fee = $8, other_fees = $9, total_fees = $10, updated_at = NOW()
       WHERE id = $11
       RETURNING *`,
      [standard, term, academic_year, tuition_fee, development_fee, activity_fee,
        uniform_fee, textbook_fee, other_fees, total_fees, id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Fee structure not found' });
    }
    await syncStudentsForFeeStructure(pool, result.rows[0]);
    res.json({ success: true, fee_structure: result.rows[0] });
  } catch (error) {
    console.error('Error updating fee structure:', error);
    if (error.code === '23505') {
      return res.status(409).json({ success: false, error: 'A fee structure already exists for this standard, term, and academic year' });
    }
    res.status(500).json({ success: false, error: 'Unable to update fee structure' });
  }
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ success: false, error: 'A valid fee structure ID is required' });
  }

  try {
    const existing = await pool.query(
      `SELECT standard, term, academic_year
       FROM fee_structures WHERE id = $1`,
      [id]
    );
    const result = await pool.query(
      'DELETE FROM fee_structures WHERE id = $1 RETURNING id',
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Fee structure not found' });
    }
    if (existing.rows[0]) {
      await syncStudentsForFeeStructure(pool, {
        ...existing.rows[0],
        total_fees: 0
      });
    }
    res.json({ success: true, message: 'Fee structure deleted successfully' });
  } catch (error) {
    console.error('Error deleting fee structure:', error);
    res.status(500).json({ success: false, error: 'Unable to delete fee structure' });
  }
});

module.exports = router;
