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

module.exports = { normalizeFeeStructure };
