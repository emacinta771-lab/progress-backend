const feeFields = [
  'tuition_fee',
  'development_fee',
  'activity_fee',
  'uniform_fee',
  'textbook_fee',
  'other_fees'
];

const normalizeFeeStructure = (body) => {
  const standard = Number(body.standard);
  if (!Number.isInteger(standard) || standard < 1 || standard > 8) {
    return { error: 'Standard must be an integer from 1 to 8' };
  }

  const term = String(body.term || '').trim();
  if (!['Term 1', 'Term 2', 'Term 3'].includes(term)) {
    return { error: 'Term must be Term 1, Term 2, or Term 3' };
  }

  const academicYear = String(body.academic_year || '').trim();
  if (!academicYear || academicYear.length > 50) {
    return { error: 'Academic year is required and must be 50 characters or fewer' };
  }

  const fees = {};
  for (const field of feeFields) {
    const rawValue = body[field];
    if ((rawValue === undefined || rawValue === null || rawValue === '') && field === 'tuition_fee') {
      return { error: 'tuition_fee must be a non-negative number' };
    }

    const value = rawValue === undefined || rawValue === null || rawValue === ''
      ? 0
      : Number(rawValue);
    if (!Number.isFinite(value) || value < 0) {
      return { error: `${field} must be a non-negative number` };
    }
    fees[field] = value;
  }

  return {
    data: {
      standard,
      term,
      academic_year: academicYear,
      ...fees,
      total_fees: feeFields.reduce((total, field) => total + fees[field], 0)
    }
  };
};

const parseTermNumber = (term) => {
  const match = /([1-3])/.exec(String(term || '').trim());
  return match ? Number(match[1]) : null;
};

/**
 * Apply a standard fee structure to every matching student's term finances
 * and recalculate the student's overall fee totals.
 */
const syncStudentsForFeeStructure = async (db, structure) => {
  const standard = Number(structure.standard);
  const term = parseTermNumber(structure.term);
  const academicYear = String(structure.academic_year || '').trim();
  const totalFees = Number(structure.total_fees) || 0;

  if (!Number.isInteger(standard) || !term || !academicYear) return;

  await db.query(
    `INSERT INTO student_term_finances
       (student_id, academic_year, term, total_fees, amount_paid, outstanding_balance)
     SELECT s.id, $2, $3, $4, 0, $4
     FROM students s
     WHERE s.current_standard = $1
       AND COALESCE(NULLIF(BTRIM(s.academic_year), ''), TO_CHAR(CURRENT_DATE, 'YYYY')) = $2
     ON CONFLICT (student_id, academic_year, term)
     DO UPDATE SET
       total_fees = EXCLUDED.total_fees,
       outstanding_balance = GREATEST(EXCLUDED.total_fees - student_term_finances.amount_paid, 0),
       updated_at = NOW()`,
    [standard, academicYear, term, totalFees]
  );

  await db.query(
    `WITH structure_totals AS (
       SELECT s.id,
              COALESCE(SUM(fs.total_fees), 0) AS total_fees
       FROM students s
       LEFT JOIN fee_structures fs
         ON fs.standard = s.current_standard
        AND fs.academic_year =
          COALESCE(NULLIF(BTRIM(s.academic_year), ''), TO_CHAR(CURRENT_DATE, 'YYYY'))
        AND fs.is_active = TRUE
       WHERE s.current_standard = $1
         AND COALESCE(NULLIF(BTRIM(s.academic_year), ''), TO_CHAR(CURRENT_DATE, 'YYYY')) = $2
       GROUP BY s.id
     )
     UPDATE students s
     SET total_fees = structure_totals.total_fees,
         outstanding_balance = GREATEST(
           structure_totals.total_fees - COALESCE(s.amount_paid, 0),
           0
         ),
         updated_at = NOW()
     FROM structure_totals
     WHERE s.id = structure_totals.id`,
    [standard, academicYear]
  );
};

module.exports = { normalizeFeeStructure, syncStudentsForFeeStructure };
