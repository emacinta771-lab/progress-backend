const parseTermNumber = (value) => {
  const match = /^\s*(?:Term\s*)?([1-3])\s*$/i.exec(String(value ?? ''));
  return match ? Number(match[1]) : null;
};

const recordTermPayment = async (client, { studentId, academicYear, term, totalFees, amount }) => {
  await client.query(
    `INSERT INTO student_term_finances
       (student_id, academic_year, term, total_fees, amount_paid, outstanding_balance)
     VALUES ($1, $2, $3, $4, 0, $4)
     ON CONFLICT (student_id, academic_year, term) DO NOTHING`,
    [studentId, academicYear, term, totalFees]
  );

  const result = await client.query(
    `UPDATE student_term_finances
     SET amount_paid = amount_paid + $1,
         outstanding_balance = GREATEST(total_fees - (amount_paid + $1), 0),
         updated_at = NOW()
     WHERE student_id = $2 AND academic_year = $3 AND term = $4
     RETURNING total_fees, amount_paid, outstanding_balance`,
    [amount, studentId, academicYear, term]
  );

  return result.rows[0];
};

module.exports = { parseTermNumber, recordTermPayment };
